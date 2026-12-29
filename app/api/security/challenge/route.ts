import { NextRequest, NextResponse } from "next/server";
import {
  checkEndpointRateLimit,
  issueHumanChallenge,
  type HumanVerificationPurpose,
} from "@/lib/human-verification";

export const dynamic = "force-dynamic";

const ALLOWED_PURPOSES = new Set<HumanVerificationPurpose>([
  "login",
  "register_client",
  "register_worker",
  "forgot_password",
  "admin_login",
]);

function getClientIp(req: NextRequest): string {
  const trusted = req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-real-ip");
  const forwarded = process.env.VERCEL ? "" : req.headers.get("x-forwarded-for") || "";
  return (trusted || forwarded).split(",")[0]?.trim() || "127.0.0.1";
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (checkEndpointRateLimit(`challenge:${ip}`, 60, 5 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many challenge requests. Please wait a moment." },
      { status: 429, headers: { "Cache-Control": "no-store" } },
    );
  }

  const rawPurpose = req.nextUrl.searchParams.get("purpose") || "login";
  const purpose: HumanVerificationPurpose = ALLOWED_PURPOSES.has(rawPurpose as HumanVerificationPurpose)
    ? (rawPurpose as HumanVerificationPurpose)
    : "login";

  const challenge = issueHumanChallenge(purpose);
  const host = (req.headers.get("host") || req.nextUrl.hostname || "").toLowerCase();
  const isLocalHost =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]");

  if (isLocalHost && challenge.mode !== "builtin") {
    return NextResponse.json(
      {
        ...challenge,
        mode: "builtin",
        recaptchaSiteKey: undefined,
        turnstileSiteKey: undefined,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(challenge, {
    headers: { "Cache-Control": "no-store" },
  });
}
