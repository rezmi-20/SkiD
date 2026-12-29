import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { sanitizeText } from "@/lib/sanitize";
import { getWorkerAccessRoute } from "@/lib/worker-routing";
import { purgeIncompleteNeonAuthUser } from "@/lib/auth/account-cleanup";

export const dynamic = "force-dynamic";

const completeSocialProfileSchema = z.object({
  role: z.enum(["client", "worker"]),
  fullName: z.string().min(2).max(255),
  phone: z.string().min(9).max(20).regex(/^\+?[0-9\-() ]{9,20}$/, "Invalid phone number format"),
  avatarDataUrl: z.string().max(400_000).optional(),
});

async function getExistingUserRoute(userId: string) {
  const rows = await sql`
    SELECT
      u.role,
      u.is_suspended,
      wp.is_verified AS worker_is_verified,
      wp.verification_status AS worker_verification_status,
      (
        wp.fayda_doc_url IS NOT NULL
        AND length(wp.fayda_doc_url) > 0
        AND wp.fin_last4 IS NOT NULL
        AND length(wp.fin_last4) = 4
        AND wp.fin_encrypted IS NOT NULL
        AND length(wp.fin_encrypted) > 0
      ) AS worker_identity_complete
    FROM users u
    LEFT JOIN worker_profiles wp ON wp.user_id = u.id
    WHERE u.id = ${userId}
    LIMIT 1
  `;

  const user = rows[0];
  if (!user) return null;
  if (user.is_suspended) return "/login?error=suspended";
  if (user.role === "worker") {
    return getWorkerAccessRoute({
      role: user.role,
      isSuspended: user.is_suspended,
      isVerified: Boolean(user.worker_is_verified && user.worker_identity_complete),
      verificationStatus: user.worker_identity_complete === false && user.worker_verification_status === "approved" ? "incomplete" : user.worker_verification_status,
      identityComplete: user.worker_identity_complete,
    });
  }
  if (user.role === "client") return "/client/dashboard";
  return "/login?error=unknown_role";
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const route = await getExistingUserRoute(session.user.id);
  return NextResponse.json({
    completed: Boolean(route),
    route,
    id: session.user.id,
    email: session.user.email ?? "",
    name: session.user.name ?? "",
    avatarUrl: typeof (session.user as any).image === "string" ? (session.user as any).image : "",
    emailVerified: Boolean(session.user.emailVerified),
  });
}

export async function DELETE() {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    return NextResponse.json({ cleared: false });
  }

  const cleared = await purgeIncompleteNeonAuthUser({
    userId: session.user.id,
    email: session.user.email,
    allowSocialOnlyWithoutAppUser: true,
    allowCredentialWithoutAppUser: true,
  }).catch(() => false);

  return NextResponse.json({ cleared });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    return NextResponse.json({ error: "Sign in again before completing your profile." }, { status: 401 });
  }

  const neonRows = await sql`
    SELECT id, "emailVerified"
    FROM neon_auth.user
    WHERE id = ${session.user.id}
    LIMIT 1
  `;
  if (neonRows.length === 0) {
    return NextResponse.json({ error: "Your previous session expired. Please register or log in again." }, { status: 401 });
  }
  if (!neonRows[0].emailVerified) {
    return NextResponse.json({ error: "Please verify your email address before completing your profile." }, { status: 403 });
  }

  const existingRoute = await getExistingUserRoute(session.user.id);
  if (existingRoute) {
    return NextResponse.json({ completed: true, route: existingRoute });
  }

  const body = await req.json().catch(() => null);
  const parsed = completeSocialProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile details.", details: parsed.error.flatten() }, { status: 400 });
  }

  const emailRows = await sql`
    SELECT id
    FROM users
    WHERE lower(email) = lower(${session.user.email})
    LIMIT 1
  `;

  if (emailRows[0] && emailRows[0].id !== session.user.id) {
    return NextResponse.json(
      { error: "An account already exists with this email. Sign in with email and password, then connect Google from account settings when available." },
      { status: 409 },
    );
  }

  const fullName = sanitizeText(parsed.data.fullName);
  const phoneDigits = parsed.data.phone.replace(/\D/g, "");
  const phone = phoneDigits.length === 10 && phoneDigits.startsWith("0") ? phoneDigits.slice(1) : phoneDigits;
  if (!/^\d{9}$/.test(phone)) {
    return NextResponse.json({ error: "Enter a valid 9-digit phone number without the +251 country code." }, { status: 400 });
  }

  const rawAvatar = parsed.data.avatarDataUrl || "";
  const googleAvatar = typeof (session.user as any).image === "string" ? (session.user as any).image : "";
  let resolvedAvatarUrl: string | null = null;
  if (rawAvatar) {
    const avatarMatch = rawAvatar.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/);
    if (!avatarMatch || avatarMatch[2].length > 341_336) {
      return NextResponse.json({ error: "A JPG, PNG, or WEBP profile photo under 250 KB is required." }, { status: 400 });
    }
    resolvedAvatarUrl = rawAvatar;
  } else if (googleAvatar && /^https:\/\//i.test(googleAvatar)) {
    resolvedAvatarUrl = googleAvatar;
  } else {
    return NextResponse.json({ error: "A profile photo is required to complete your account." }, { status: 400 });
  }

  try {
    await sql.transaction([
      sql`
        INSERT INTO users (id, email, password_hash, role, phone)
        VALUES (${session.user.id}, ${session.user.email}, 'managed_by_neon_auth_google', ${parsed.data.role}, ${phone})
      `,
      parsed.data.role === "worker"
        ? sql`
            INSERT INTO worker_profiles (user_id, full_name, avatar_url, verification_status, is_verified)
            VALUES (${session.user.id}, ${fullName}, ${resolvedAvatarUrl}, 'pending', false)
          `
        : sql`
            INSERT INTO client_profiles (user_id, full_name, avatar_url, verification_status, is_verified)
            VALUES (${session.user.id}, ${fullName}, ${resolvedAvatarUrl}, 'not_started', false)
          `,
    ]);

    const route = await getExistingUserRoute(session.user.id);
    return NextResponse.json({ completed: true, route: route || "/login" }, { status: 201 });
  } catch (error: any) {
    console.error("[SOCIAL_PROFILE_COMPLETE_ERROR]", error);
    if (error.code === "23505" || error.message?.includes("unique constraint")) {
      return NextResponse.json({ error: "Account profile already exists. Please sign in again." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not complete social profile." }, { status: 500 });
  }
}
