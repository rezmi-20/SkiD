import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { purgeIncompleteNeonAuthUser, purgeUnverifiedSignupByEmailOrPhone } from "@/lib/auth/account-cleanup";
import { validateFin } from "@/lib/fin-protection";
import {
  checkEndpointRateLimit,
  issueRegistrationSignInPass,
  verifyHumanSubmission,
} from "@/lib/human-verification";
import { TEXT_ONLY_NAME_REGEX } from "@/lib/input-validation";

const humanVerificationSchema = z.object({
  token: z.string().optional(),
  answer: z.string().optional(),
  recaptchaToken: z.string().optional(),
  turnstileToken: z.string().optional(),
  honeypot: z.string().optional(),
});

const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter.")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter.")
  .regex(/[0-9]/, "Password must contain at least one number.")
  .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character.");

const preflightSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  phone: z.string().trim().regex(/^\+?[0-9]{9,15}$/, "Phone number must contain digits only (at least 9 digits)."),
  role: z.enum(["client", "worker"]),
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be 120 characters or fewer.")
    .regex(TEXT_ONLY_NAME_REGEX, "Full name must contain letters only (no numbers or symbols)."),
  password: z.string().optional().default(""),
  isSocialRegistration: z.boolean().optional(),
  wantsVerification: z.boolean().optional(),
  faydaFinNumber: z.string().optional(),
  humanVerification: humanVerificationSchema.optional(),
});

export async function POST(req: NextRequest) {
  try {
    const trustedProxyIp = req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-real-ip");
    const forwardedFor = process.env.VERCEL ? "" : req.headers.get("x-forwarded-for") || "";
    const ipAddress = (trustedProxyIp || forwardedFor).split(",")[0]?.trim() || "127.0.0.1";

    if (checkEndpointRateLimit(`preflight:${ipAddress}`, 12, 15 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please wait a few minutes and try again." },
        { status: 429, headers: { "Retry-After": "300", "Cache-Control": "no-store" } },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = preflightSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid registration details.";
      return NextResponse.json({ error: firstIssue }, { status: 400 });
    }

    const humanCheck = await verifyHumanSubmission({
      purpose: parsed.data.role === "worker" ? "register_worker" : "register_client",
      token: parsed.data.humanVerification?.token,
      answer: parsed.data.humanVerification?.answer,
      recaptchaToken: parsed.data.humanVerification?.recaptchaToken,
      turnstileToken: parsed.data.humanVerification?.turnstileToken,
      honeypot: parsed.data.humanVerification?.honeypot,
      remoteIp: ipAddress,
    });
    if (!humanCheck.ok) {
      return NextResponse.json(
        { error: humanCheck.error || "Please complete the human security check." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const isSocialRegistration = Boolean(parsed.data.isSocialRegistration);
    if (isSocialRegistration) {
      const session = await auth();
      if (
        !session?.user?.id ||
        !session.user.email ||
        !session.user.emailVerified ||
        session.user.email.trim().toLowerCase() !== normalizedEmail
      ) {
        return NextResponse.json(
          { error: "Your Google session expired. Please sign in with Google again." },
          { status: 401 },
        );
      }
      if (parsed.data.password && parsed.data.password.length > 0) {
        const pwCheck = strongPasswordSchema.safeParse(parsed.data.password);
        if (!pwCheck.success) {
          return NextResponse.json(
            { error: pwCheck.error.issues[0]?.message || "Password does not meet complexity requirements." },
            { status: 400 },
          );
        }
      }
    } else {
      const pwCheck = strongPasswordSchema.safeParse(parsed.data.password);
      if (!pwCheck.success) {
        return NextResponse.json(
          { error: pwCheck.error.issues[0]?.message || "Password does not meet complexity requirements." },
          { status: 400 },
        );
      }
    }

    const digits = parsed.data.phone.replace(/\D/g, "");
    const normalizedPhone = digits.length === 10 && digits.startsWith("0") ? digits.slice(1) : digits;
    if (!/^\d{9}$/.test(normalizedPhone)) {
      return NextResponse.json(
        { error: "Enter your phone number as 9 digits, without the +251 country code." },
        { status: 400 },
      );
    }

    if (parsed.data.role === "worker" || parsed.data.wantsVerification) {
      if (!validateFin(parsed.data.faydaFinNumber)) {
        return NextResponse.json({ error: "FIN must be exactly 12 digits." }, { status: 400 });
      }
    }

    // Purge any abandoned unverified signup (where OTP was never verified and no
    // immutable business/KYC events exist) so registration behaves atomically.
    await purgeUnverifiedSignupByEmailOrPhone({
      email: normalizedEmail,
      phone: normalizedPhone,
    });

    const existingEmailUsers = await sql`
      SELECT id
      FROM users
      WHERE lower(email) = ${normalizedEmail}
      LIMIT 1
    `;
    if (existingEmailUsers.length > 0) {
      return NextResponse.json(
        { error: "An account already exists with this email. Please log in instead." },
        { status: 409 },
      );
    }

    const existingPhoneUsers = await sql`
      SELECT id
      FROM users
      WHERE phone = ${normalizedPhone}
         OR phone = ${`0${normalizedPhone}`}
      LIMIT 1
    `;
    if (existingPhoneUsers.length > 0) {
      return NextResponse.json(
        { error: "An account already exists with this phone number." },
        { status: 409 },
      );
    }

    if (isSocialRegistration) {
      return NextResponse.json({
        ok: true,
        isSocialRegistration: true,
      });
    }

    // If an earlier aborted signup left an unverified Neon Auth row — or an
    // abandoned OAuth/Google login with no password and no `users` record —
    // clean it up before starting fresh so email+password OTP registration works atomically.
    const neonUsers = await sql`
      SELECT id, email, "emailVerified"
      FROM neon_auth.user
      WHERE lower(email) = ${normalizedEmail}
      LIMIT 1
    `;
    const orphan = neonUsers[0];
    if (orphan) {
      const purged = await purgeIncompleteNeonAuthUser({
        userId: String(orphan.id),
        email: normalizedEmail,
        allowSocialOnlyWithoutAppUser: true,
      });
      if (purged) {
        return NextResponse.json({
          ok: true,
          purgedIncompleteAccount: true,
          registrationSignInPass: issueRegistrationSignInPass(normalizedEmail),
        });
      }
      return NextResponse.json({
        ok: true,
        existingVerifiedAuthAccount: true,
        registrationSignInPass: issueRegistrationSignInPass(normalizedEmail),
      });
    }

    return NextResponse.json({
      ok: true,
      registrationSignInPass: issueRegistrationSignInPass(normalizedEmail),
    });
  } catch (error) {
    console.error("[REGISTER_PREFLIGHT_ERROR]", error instanceof Error ? error.message : "UnknownError");
    return NextResponse.json(
      { error: "Could not validate registration details right now. Please try again." },
      { status: 500 },
    );
  }
}
