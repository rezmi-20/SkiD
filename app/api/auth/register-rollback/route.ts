import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { purgeIncompleteNeonAuthUser, purgeUnverifiedSignupByEmailOrPhone } from "@/lib/auth/account-cleanup";
import { verifyRegistrationSignInPass } from "@/lib/human-verification";

const rollbackSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().optional().default(""),
  neonUserId: z.string().uuid().optional(),
  registrationSignInPass: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = rollbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid rollback request." }, { status: 400 });
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const session = await auth();
    let authorized = Boolean(
      (session?.user?.email && session.user.email.trim().toLowerCase() === normalizedEmail) ||
      (parsed.data.registrationSignInPass &&
        verifyRegistrationSignInPass(parsed.data.registrationSignInPass, normalizedEmail))
    );

    if (!authorized && parsed.data.password && process.env.NEON_AUTH_BASE_URL) {
      const origin =
        req.nextUrl.origin ||
        process.env.NEXT_PUBLIC_APP_URL ||
        (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
      const verifyRes = await fetch(`${process.env.NEON_AUTH_BASE_URL}/sign-in/email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
        },
        body: JSON.stringify({
          email: normalizedEmail,
          password: parsed.data.password,
        }),
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);
      if (verifyRes && (verifyRes.ok || verifyRes.status === 403)) {
        authorized = true;
      }
    }

    if (!authorized) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const purgedFull = await purgeUnverifiedSignupByEmailOrPhone({
      userId: parsed.data.neonUserId,
      email: normalizedEmail,
    });
    const purgedAuth = await purgeIncompleteNeonAuthUser({
      userId: parsed.data.neonUserId,
      email: normalizedEmail,
    });

    return NextResponse.json({ purged: purgedFull || purgedAuth });
  } catch (error) {
    console.error("[REGISTER_ROLLBACK_ERROR]", error instanceof Error ? error.message : "UnknownError");
    return NextResponse.json({ error: "Rollback failed" }, { status: 500 });
  }
}
