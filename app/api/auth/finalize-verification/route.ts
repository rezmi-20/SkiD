import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import { recordVerificationSubmission } from "@/lib/verification-operations";
import { createNotification } from "@/lib/actions/notifications";

const finalizeSchema = z.object({
  identifier: z.string().trim().min(3),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = finalizeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid verification finalization request." }, { status: 400 });
    }

    const raw = parsed.data.identifier.trim();
    const isEmail = raw.includes("@");
    const phoneDigits = raw.replace(/\D/g, "");
    const normalizedPhone = phoneDigits.length === 10 && phoneDigits.startsWith("0") ? phoneDigits.slice(1) : phoneDigits;

    const userRows = isEmail
      ? await sql`
          SELECT u.id, u.role, nu."emailVerified" AS email_verified
          FROM users u
          JOIN neon_auth.user nu ON nu.id = u.id
          WHERE lower(u.email) = ${raw.toLowerCase()}
          LIMIT 1
        `
      : await sql`
          SELECT u.id, u.role, nu."emailVerified" AS email_verified
          FROM users u
          JOIN neon_auth.user nu ON nu.id = u.id
          WHERE u.phone = ${normalizedPhone}
             OR u.phone = ${`0${normalizedPhone}`}
          LIMIT 1
        `;

    const account = userRows[0];
    if (!account) {
      return NextResponse.json({ ok: true, skipped: "no_profile" });
    }
    if (!account.email_verified) {
      return NextResponse.json({ error: "Email has not been verified yet." }, { status: 403 });
    }

    const userId = String(account.id);
    const role = String(account.role);

    if (role === "worker") {
      const wpRows = await sql`
        SELECT fayda_doc_url, fin_last4
        FROM worker_profiles
        WHERE user_id = ${userId}
        LIMIT 1
      `;
      const existingAttempts = await sql`
        SELECT id FROM verification_attempts
        WHERE account_user_id = ${userId} AND account_type = 'worker'
        LIMIT 1
      `;
      if (wpRows[0]?.fayda_doc_url && existingAttempts.length === 0) {
        await recordVerificationSubmission(
          "worker",
          userId,
          wpRows[0].fayda_doc_url,
          wpRows[0].fin_last4 ?? null,
        );
      }
    } else if (role === "client") {
      const cpRows = await sql`
        SELECT fayda_doc_url, fin_last4
        FROM client_profiles
        WHERE user_id = ${userId}
        LIMIT 1
      `;
      const existingAttempts = await sql`
        SELECT id FROM verification_attempts
        WHERE account_user_id = ${userId} AND account_type = 'client'
        LIMIT 1
      `;
      if (cpRows[0]?.fayda_doc_url && cpRows[0]?.fin_last4 && existingAttempts.length === 0) {
        await recordVerificationSubmission(
          "client",
          userId,
          cpRows[0].fayda_doc_url,
          cpRows[0].fin_last4,
        );
        await sql`
          INSERT INTO audit_logs (user_id, action, details)
          VALUES (
            ${userId},
            'client_verification_submitted',
            ${JSON.stringify({
              userId,
              status: "pending",
              source: "registration",
              timestamp: new Date().toISOString(),
            })}
          )
        `.catch(() => undefined);
      }

      const existingNotif = await sql`
        SELECT id FROM notifications
        WHERE user_id = ${userId} AND type = 'identity_verification_required'
        LIMIT 1
      `;
      if (existingNotif.length === 0) {
        await createNotification({
          userId,
          type: "identity_verification_required",
          title: "Complete Fayda Verification",
          body: "Complete Fayda identity verification before creating or signing legally binding contracts.",
          linkHref: "/client/profile/settings?verify=1",
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[FINALIZE_VERIFICATION_ERROR]", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ error: "Could not finalize verification state." }, { status: 500 });
  }
}
