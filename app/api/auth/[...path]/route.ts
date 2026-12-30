import { auth } from "@/lib/auth/server";
import { NextRequest, NextResponse } from "next/server";
import { checkLoginAttempts, logLoginAttempt } from "@/lib/actions/auth";
import { createHmac } from "node:crypto";
import { sql } from "@/lib/db";
import {
  checkEndpointRateLimit,
  verifyHumanSubmission,
  verifyRegistrationSignInPass,
} from "@/lib/human-verification";

export const dynamic = 'force-dynamic';

const handlers = auth.handler();

function getConfiguredOrigins(req: NextRequest) {
  const values = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_BASE_URL,
    process.env.BASE_URL,
    process.env.CALLBACK_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    ...(process.env.CORS_ALLOWED_ORIGINS || "").split(","),
  ];

  if (process.env.NODE_ENV !== "production") {
    values.push("http://localhost:3000", "http://127.0.0.1:3000");
  }

  const origins = new Set<string>();
  for (const value of values) {
    if (!value?.trim()) continue;
    try {
      origins.add(new URL(value.trim()).origin);
    } catch {
      // Invalid optional origin configuration is ignored. The incoming origin
      // still has to match this request's origin exactly.
    }
  }

  try {
    origins.add(new URL(req.url).origin);
  } catch {
    // The framework provides a valid request URL; keep the check fail-closed
    // if that assumption ever changes.
  }

  return origins;
}

function hasTrustedOrigin(req: NextRequest) {
  const origin = req.headers.get("origin") || req.headers.get("referer");
  if (!origin) return req.method === "GET" || req.method === "HEAD";
  try {
    const parsed = new URL(origin);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      getConfiguredOrigins(req).has(parsed.origin);
  } catch {
    return false;
  }
}

function isRemovedDebugAuthPath(req: NextRequest) {
  return new URL(req.url).pathname === "/api/auth/debug-session";
}

function normalizePhoneIdentifier(value: string) {
  if (value.length > 32 || !/^[+\d\s().-]+$/.test(value)) return null;
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return /^\d{9}$/.test(digits) ? digits : null;
}

async function resolvePhoneIdentifier(value: string) {
  const normalizedPhone = normalizePhoneIdentifier(value);
  if (!normalizedPhone) return null;

  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!secret) throw new Error("Phone authentication is not configured.");

  const phoneHash = createHmac("sha256", secret).update(normalizedPhone).digest("hex");
  const rows = await sql`
    SELECT email, role
    FROM users
    WHERE regexp_replace(phone, '[^0-9]', '', 'g') ~ '^(251|0)?[0-9]{9}$'
      AND regexp_replace(regexp_replace(phone, '[^0-9]', '', 'g'), '^(251|0)', '') = ${normalizedPhone}
    LIMIT 1
  `;

  const email = typeof rows?.[0]?.email === "string" ? rows[0].email.trim() : "";
  const role = typeof rows?.[0]?.role === "string" ? rows[0].role : null;
  // Old phone-only identities have no Neon Auth account. Treat them like an
  // unknown phone and keep the same generic sign-in response.
  if (email && !email.toLowerCase().startsWith("phone-")) {
    return { exists: true, normalizedPhone, email, rateLimitKey: email.toLowerCase(), role };
  }

  // A deterministic, non-routable identifier lets the existing login limit
  // apply without recording or returning the raw phone number.
  return {
    exists: false,
    normalizedPhone,
    email: `phone-${phoneHash}@invalid.invalid`,
    rateLimitKey: `phone-${phoneHash}@invalid.invalid`,
    role: null,
  };
}

function accountNotFoundResponse(identifierType: "email" | "phone", normalizedIdentifier: string) {
  const query = new URLSearchParams({ from: "login" });
  query.set(identifierType, normalizedIdentifier);
  return NextResponse.json(
    {
      code: "ACCOUNT_NOT_FOUND",
      message:
        identifierType === "phone"
          ? "No DireSkill account was found for this phone number. Redirecting you to registration..."
          : "No DireSkill account was found for this email. Redirecting you to registration...",
      redirectTo: `/register/client?${query.toString()}`,
      identifierType,
      normalizedIdentifier,
    },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}

async function shouldRedirectMissingAccount(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.endsWith("@invalid.invalid")) return true;
  try {
    const adminRows = await sql`
      SELECT id FROM admin_employees WHERE lower(work_email) = ${normalized} LIMIT 1
    `;
    if (adminRows.length > 0) return false;

    const userRows = await sql`
      SELECT id, role FROM users WHERE lower(email) = ${normalized} LIMIT 1
    `;
    if (userRows.length > 0) return false;

    const authRows = await sql`
      SELECT id, "emailVerified" FROM neon_auth."user" WHERE lower(email) = ${normalized} LIMIT 1
    `;
    if (authRows.length > 0 && authRows[0].emailVerified) return false;
    return true;
  } catch {
    return false;
  }
}

function createRewrittenAuthRequest(req: NextRequest, body: any, email: string) {
  const headers = new Headers(req.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  return new NextRequest(req.url, {
    method: req.method,
    headers,
    body: JSON.stringify({ ...body, email }),
  });
}

function invalidCredentialsResponse() {
  return NextResponse.json(
    { message: "Invalid email or password.", code: "INVALID_CREDENTIALS" },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

async function proxySignInWithRateLimit(
  req: NextRequest,
  context: any,
  body: any,
  email: string,
  rateLimitKey: string,
  missingAccountFallback?: { type: "email" | "phone"; identifier: string; missingKnown?: boolean },
) {
  const forwardedRequest = createRewrittenAuthRequest(req, body, email);
  const trustedProxyIp = req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-real-ip");
  const forwardedFor = process.env.VERCEL ? "" : req.headers.get("x-forwarded-for") || "";
  const rawIp = (trustedProxyIp || forwardedFor).split(",")[0]?.trim() || "127.0.0.1";
  const ipAddress = rawIp.startsWith("::ffff:") ? rawIp.slice(7) : rawIp;
  const userAgent = req.headers.get("user-agent") || "unknown";

  let isLockedOut: boolean;
  try {
    isLockedOut = await checkLoginAttempts(rateLimitKey, ipAddress);
  } catch {
    console.error("[LOGIN_RATE_LIMIT_UNAVAILABLE]");
    return NextResponse.json(
      {
        message: "Sign-in is temporarily unavailable. Please retry shortly.",
        error: "Sign-in is temporarily unavailable. Please retry shortly.",
        code: "RATE_LIMIT_UNAVAILABLE",
      },
      { status: 503, headers: { "Retry-After": "30", "Cache-Control": "no-store" } },
    );
  }

  if (isLockedOut) {
    return NextResponse.json(
      {
        message: "Too many failed attempts. Try again in 15 minutes.",
        error: "Too many failed attempts. Try again in 15 minutes.",
        code: "TOO_MANY_ATTEMPTS",
      },
      { status: 429, headers: { "Retry-After": "900", "Cache-Control": "no-store" } },
    );
  }

  if (missingAccountFallback?.missingKnown) {
    await logLoginAttempt(rateLimitKey, false, ipAddress, userAgent);
    return accountNotFoundResponse(missingAccountFallback.type, missingAccountFallback.identifier);
  }

  const response = await handlers.POST(forwardedRequest, context);
  await logLoginAttempt(rateLimitKey, response.status >= 200 && response.status < 300, ipAddress, userAgent);

  if (response.status === 401 && missingAccountFallback) {
    const missing = await shouldRedirectMissingAccount(email);
    if (missing) {
      return accountNotFoundResponse(missingAccountFallback.type, missingAccountFallback.identifier);
    }
  }

  return response;
}

export async function GET(req: NextRequest, context: any) {
  if (isRemovedDebugAuthPath(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (!hasTrustedOrigin(req)) {
    return NextResponse.json({ error: "Untrusted request origin." }, { status: 403 });
  }

  const path = new URL(req.url).pathname;
  if (path.endsWith("/get-session")) {
    const hasToken = req.cookies.getAll().some((c) => c.name.includes("session_token") || c.name.includes("session_data"));
    if (!hasToken) {
      return NextResponse.json(null, { status: 200 });
    }
  }

  try {
    const res = await handlers.GET(req, context);
    if (path.endsWith("/get-session") && res.status >= 500) {
      return NextResponse.json(null, { status: 200 });
    }
    return res;
  } catch {
    if (path.endsWith("/get-session")) {
      return NextResponse.json(null, { status: 200 });
    }
    return NextResponse.json({ error: "Authentication service temporarily unavailable" }, { status: 503 });
  }
}

function getClientIp(req: NextRequest): string {
  const trustedProxyIp = req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-real-ip");
  const forwardedFor = process.env.VERCEL ? "" : req.headers.get("x-forwarded-for") || "";
  const raw = (trustedProxyIp || forwardedFor).split(",")[0]?.trim() || "127.0.0.1";
  return raw.startsWith("::ffff:") ? raw.slice(7) : raw;
}

function readHumanVerificationHeader(req: NextRequest) {
  const raw = req.headers.get("x-human-verification");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as {
      token?: string;
      answer?: string;
      recaptchaToken?: string;
      turnstileToken?: string;
      honeypot?: string;
      registrationSignInPass?: string;
    };
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest, context: any) {
  if (isRemovedDebugAuthPath(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (!hasTrustedOrigin(req)) {
    return NextResponse.json({ error: "Untrusted request origin." }, { status: 403 });
  }

  const path = new URL(req.url).pathname;
  const ipAddress = getClientIp(req);

  if (path.endsWith("/sign-in/email")) {
    const body = await req.clone().json().catch(() => null);
    const input = typeof body?.email === "string" ? body.email.trim() : "";
    const hv = readHumanVerificationHeader(req);
    const hasRegPass =
      Boolean(hv?.registrationSignInPass) &&
      input.includes("@") &&
      verifyRegistrationSignInPass(String(hv?.registrationSignInPass || ""), input);

    if (!hasRegPass) {
      const humanCheck = await verifyHumanSubmission({
        purpose: "login",
        token: hv?.token,
        answer: hv?.answer,
        recaptchaToken: hv?.recaptchaToken,
        turnstileToken: hv?.turnstileToken,
        honeypot: hv?.honeypot,
        remoteIp: ipAddress,
      });
      if (!humanCheck.ok) {
        return NextResponse.json(
          { message: humanCheck.error || "Please complete the human security check.", code: "HUMAN_VERIFICATION_FAILED" },
          { status: 403, headers: { "Cache-Control": "no-store" } },
        );
      }
    }

    if (input.includes("@")) {
      return proxySignInWithRateLimit(req, context, body, input, input.toLowerCase(), {
        type: "email",
        identifier: input.toLowerCase(),
      });
    }
    if (input) {
      try {
        const resolved = await resolvePhoneIdentifier(input);
        if (!resolved) return invalidCredentialsResponse();
        return proxySignInWithRateLimit(req, context, body, resolved.email, resolved.rateLimitKey, {
          type: "phone",
          identifier: resolved.normalizedPhone,
          missingKnown: !resolved.exists,
        });
      } catch {
        console.error("[PHONE_AUTH_LOOKUP_FAILED]");
        return NextResponse.json(
          { error: "Sign-in is temporarily unavailable. Please retry shortly." },
          { status: 503, headers: { "Retry-After": "30", "Cache-Control": "no-store" } },
        );
      }
    }
  }

  if (path.endsWith("/sign-in/social")) {
    try {
      const response = await handlers.POST(req, context);
      const isHttps =
        req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
      if (!isHttps && response.headers.getSetCookie().length > 0) {
        const headers = new Headers(response.headers);
        for (const sc of response.headers.getSetCookie()) {
          const match = sc.match(/^__Secure-(neon-auth\.session_chall[ae]nge)=([^;]+)(.*)$/i);
          if (match) {
            const cookieName = match[1];
            const cookieVal = match[2];
            const attrs = match[3].replace(/;\s*Secure/gi, "");
            headers.append("Set-Cookie", `${cookieName}=${cookieVal}${attrs}`);
          }
        }
        return new NextResponse(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      }
      return response;
    } catch {
      return NextResponse.json(
        {
          code: "OAUTH_UNAVAILABLE",
          error: "Unable to connect to Google sign-in right now. Please try again.",
          message: "Unable to connect to Google sign-in right now. Please try again.",
        },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  if (path.endsWith("/request-password-reset") || path.endsWith("/forget-password")) {
    if (checkEndpointRateLimit(`pwdreset:${ipAddress}`, 8, 15 * 60 * 1000)) {
      return NextResponse.json(
        { message: "Too many password reset requests. Please try again later." },
        { status: 429, headers: { "Retry-After": "900", "Cache-Control": "no-store" } },
      );
    }
    const hv = readHumanVerificationHeader(req);
    const humanCheck = await verifyHumanSubmission({
      purpose: "forgot_password",
      token: hv?.token,
      answer: hv?.answer,
      recaptchaToken: hv?.recaptchaToken,
      turnstileToken: hv?.turnstileToken,
      honeypot: hv?.honeypot,
      remoteIp: ipAddress,
    });
    if (!humanCheck.ok) {
      return NextResponse.json(
        { message: humanCheck.error || "Please complete the human security check." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  if (path.endsWith("/sign-up/email")) {
    if (checkEndpointRateLimit(`signup:${ipAddress}`, 12, 15 * 60 * 1000)) {
      return NextResponse.json(
        { message: "Too many signup requests. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": "300", "Cache-Control": "no-store" } },
      );
    }
  }

  if (path.endsWith("/email-otp/verify-email") || path.endsWith("/email-otp/send-verification-otp")) {
    if (path.endsWith("/email-otp/send-verification-otp") && checkEndpointRateLimit(`otp:${ipAddress}`, 10, 15 * 60 * 1000)) {
      return NextResponse.json(
        { message: "Too many verification code requests. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": "300", "Cache-Control": "no-store" } },
      );
    }
    const body = await req.clone().json().catch(() => null);
    const input = typeof body?.email === "string" ? body.email.trim() : "";
    if (input && !input.includes("@")) {
      try {
        const resolved = await resolvePhoneIdentifier(input);
        if (!resolved) return invalidCredentialsResponse();
        return handlers.POST(createRewrittenAuthRequest(req, body, resolved.email), context);
      } catch {
        console.error("[PHONE_AUTH_LOOKUP_FAILED]");
        return NextResponse.json(
          { error: "Verification is temporarily unavailable. Please retry shortly." },
          { status: 503, headers: { "Retry-After": "30", "Cache-Control": "no-store" } },
        );
      }
    }
  }

  return handlers.POST(req, context);
}

export async function PUT(req: NextRequest, context: any) {
  if (!hasTrustedOrigin(req)) return NextResponse.json({ error: "Untrusted request origin." }, { status: 403 });
  return handlers.PUT(req, context);
}

export async function DELETE(req: NextRequest, context: any) {
  if (!hasTrustedOrigin(req)) return NextResponse.json({ error: "Untrusted request origin." }, { status: 403 });
  return handlers.DELETE(req, context);
}

export async function PATCH(req: NextRequest, context: any) {
  if (!hasTrustedOrigin(req)) return NextResponse.json({ error: "Untrusted request origin." }, { status: 403 });
  return handlers.PATCH(req, context);
}
