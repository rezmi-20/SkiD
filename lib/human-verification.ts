import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { CircuitBreaker, withTimeout } from "./provider-resilience.ts";

/**
 * Multi-provider Human Verification (CAPTCHA & Anti-Bot Protection):
 *  - When NEXT_PUBLIC_RECAPTCHA_SITE_KEY + RECAPTCHA_SECRET_KEY are configured,
 *    verifies Google reCAPTCHA tokens server-side (`siteverify`, 4s timeout + breaker).
 *  - Else when NEXT_PUBLIC_TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY are configured,
 *    verifies Cloudflare Turnstile tokens server-side (4s timeout + breaker).
 *  - When external CAPTCHA keys are omitted OR the external provider fails/is
 *    unreachable, automatically uses a server-signed stateless HMAC-SHA256
 *    arithmetic challenge with nonce replay guard, honeypot, and dwell timer.
 */

export type HumanVerificationPurpose =
  | "login"
  | "register_client"
  | "register_worker"
  | "forgot_password"
  | "admin_login";

export interface IssuedChallenge {
  mode: "recaptcha" | "turnstile" | "builtin";
  recaptchaSiteKey?: string;
  turnstileSiteKey?: string;
  question: string;
  token: string;
  issuedAt: number;
  expiresAt: number;
  minDelayMs: number;
}

export interface HumanVerificationSubmission {
  token?: string | null;
  answer?: string | null;
  recaptchaToken?: string | null;
  turnstileToken?: string | null;
  honeypot?: string | null;
  purpose: HumanVerificationPurpose;
  remoteIp?: string | null;
  /** Optional clock override for deterministic unit tests. */
  nowMs?: number;
}

export interface HumanVerificationResult {
  ok: boolean;
  provider: "recaptcha" | "turnstile" | "builtin";
  error?: string;
}

const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const MIN_HUMAN_DELAY_MS = 700;
const MAX_USED_NONCES = 5000;
const PROVIDER_TIMEOUT_MS = 4000;

const usedNonces = new Set<string>();
const ipBuckets = new Map<string, number[]>();
const recaptchaBreaker = new CircuitBreaker("Google reCAPTCHA", {
  failureThreshold: 3,
  cooldownMs: 60_000,
});
const turnstileBreaker = new CircuitBreaker("Cloudflare Turnstile", {
  failureThreshold: 3,
  cooldownMs: 60_000,
});

export function getRecaptchaSiteKey(): string | undefined {
  return (process.env.RECAPTCHA_SITE_KEY || process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY)?.trim() || undefined;
}

export function getTurnstileSiteKey(): string | undefined {
  return (process.env.TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)?.trim() || undefined;
}

export function recaptchaConfigured(): boolean {
  return Boolean(getRecaptchaSiteKey() && process.env.RECAPTCHA_SECRET_KEY?.trim());
}

export function turnstileConfigured(): boolean {
  return Boolean(getTurnstileSiteKey() && process.env.TURNSTILE_SECRET_KEY?.trim());
}

function getSigningSecret(): string {
  const secret =
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.NEON_AUTH_COOKIE_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Human challenge signing secret is not configured.");
  }
  return "skid-dev-human-challenge-fallback-key";
}

function signChallengeDigest(
  id: string,
  expectedAnswer: string,
  issuedAt: number,
  purpose: HumanVerificationPurpose,
): string {
  return createHmac("sha256", getSigningSecret())
    .update(`human-v1:${id}:${expectedAnswer}:${issuedAt}:${purpose}`)
    .digest("hex");
}

function recordUsedNonce(nonce: string) {
  if (usedNonces.size >= MAX_USED_NONCES) {
    const oldest = usedNonces.values().next().value;
    if (oldest) usedNonces.delete(oldest);
  }
  usedNonces.add(nonce);
}

/**
 * In-memory per-IP sliding window check to slow automated form spam.
 */
export function checkEndpointRateLimit(
  bucketKey: string,
  limit: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const entries = (ipBuckets.get(bucketKey) ?? []).filter((ts) => now - ts < windowMs);
  entries.push(now);
  ipBuckets.set(bucketKey, entries);
  return entries.length > limit;
}

export function issueHumanChallenge(
  purpose: HumanVerificationPurpose,
  nowMs = Date.now(),
): IssuedChallenge {
  const a = Math.floor(Math.random() * 8) + 2; // 2..9
  const b = Math.floor(Math.random() * 8) + 1; // 1..8
  const useAdd = Math.random() >= 0.4;
  const left = useAdd ? a : Math.max(a, b) + 1;
  const right = useAdd ? b : Math.min(a, b);
  const expected = String(useAdd ? left + right : left - right);
  const question = `${left} ${useAdd ? "+" : "-"} ${right}`;
  const id = randomBytes(12).toString("hex");
  const digest = signChallengeDigest(id, expected, nowMs, purpose);
  const payload = Buffer.from(
    JSON.stringify({ id, issuedAt: nowMs, purpose, digest }),
    "utf8",
  ).toString("base64url");

  const useRecaptcha = recaptchaConfigured() && recaptchaBreaker.state !== "open";
  const useTurnstile = !useRecaptcha && turnstileConfigured() && turnstileBreaker.state !== "open";

  return {
    mode: useRecaptcha ? "recaptcha" : useTurnstile ? "turnstile" : "builtin",
    recaptchaSiteKey: useRecaptcha ? getRecaptchaSiteKey() : undefined,
    turnstileSiteKey: useTurnstile ? getTurnstileSiteKey() : undefined,
    question,
    token: payload,
    issuedAt: nowMs,
    expiresAt: nowMs + CHALLENGE_TTL_MS,
    minDelayMs: MIN_HUMAN_DELAY_MS,
  };
}

async function verifyRecaptchaToken(token: string, remoteIp?: string | null): Promise<boolean> {
  const secret = process.env.RECAPTCHA_SECRET_KEY?.trim();
  if (!secret || !token.trim()) return false;

  return recaptchaBreaker.run(() =>
    withTimeout(
      "Google reCAPTCHA",
      (async () => {
        const body = new URLSearchParams({
          secret,
          response: token.trim(),
        });
        if (remoteIp) body.set("remoteip", remoteIp);
        const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body,
          signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`reCAPTCHA HTTP ${res.status}`);
        const json = (await res.json()) as { success?: boolean; score?: number };
        if (!json.success) return false;
        if (typeof json.score === "number" && json.score < 0.5) return false;
        return true;
      })(),
      PROVIDER_TIMEOUT_MS,
    ),
  );
}

async function verifyTurnstileToken(token: string, remoteIp?: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || !token.trim()) return false;

  return turnstileBreaker.run(() =>
    withTimeout(
      "Cloudflare Turnstile",
      (async () => {
        const body = new URLSearchParams({
          secret,
          response: token.trim(),
        });
        if (remoteIp) body.set("remoteip", remoteIp);
        const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body,
          signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`Turnstile HTTP ${res.status}`);
        const json = (await res.json()) as { success?: boolean };
        return Boolean(json.success);
      })(),
      PROVIDER_TIMEOUT_MS,
    ),
  );
}

export async function verifyHumanSubmission(
  submission: HumanVerificationSubmission,
): Promise<HumanVerificationResult> {
  // 1. Honeypot must always be empty.
  if (typeof submission.honeypot === "string" && submission.honeypot.trim().length > 0) {
    return { ok: false, provider: "builtin", error: "Automated submission rejected." };
  }

  // 2a. Verify Google reCAPTCHA if configured and token provided.
  const rToken = typeof submission.recaptchaToken === "string" ? submission.recaptchaToken.trim() : "";
  if (recaptchaConfigured() && rToken) {
    try {
      const passed = await verifyRecaptchaToken(rToken, submission.remoteIp);
      if (passed) return { ok: true, provider: "recaptcha" };
      return { ok: false, provider: "recaptcha", error: "reCAPTCHA check failed. Please retry." };
    } catch {
      // Provider failure degrades to built-in signed challenge if supplied.
    }
  }

  // 2b. Verify Cloudflare Turnstile if configured and token provided.
  const tToken = typeof submission.turnstileToken === "string" ? submission.turnstileToken.trim() : "";
  if (turnstileConfigured() && tToken) {
    try {
      const passed = await verifyTurnstileToken(tToken, submission.remoteIp);
      if (passed) return { ok: true, provider: "turnstile" };
      return { ok: false, provider: "turnstile", error: "Security check failed. Please retry the CAPTCHA." };
    } catch {
      // Provider failure degrades to built-in signed challenge if supplied.
    }
  }

  // 3. Built-in stateless HMAC-SHA256 challenge verification.
  const rawToken = typeof submission.token === "string" ? submission.token.trim() : "";
  const rawAnswer = typeof submission.answer === "string" ? submission.answer.trim() : "";
  if (!rawToken || !rawAnswer) {
    return {
      ok: false,
      provider: "builtin",
      error: "Please complete the human verification check before submitting.",
    };
  }

  let parsed: { id?: unknown; issuedAt?: unknown; purpose?: unknown; digest?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(rawToken, "base64url").toString("utf8"));
  } catch {
    return { ok: false, provider: "builtin", error: "Invalid verification challenge. Please refresh it." };
  }

  const id = typeof parsed.id === "string" ? parsed.id : "";
  const issuedAt = typeof parsed.issuedAt === "number" ? parsed.issuedAt : 0;
  const purpose = typeof parsed.purpose === "string" ? parsed.purpose : "";
  const digest = typeof parsed.digest === "string" ? parsed.digest : "";

  if (!id || !issuedAt || !digest || purpose !== submission.purpose) {
    return { ok: false, provider: "builtin", error: "Verification challenge mismatch. Please refresh and retry." };
  }

  const now = submission.nowMs ?? Date.now();
  if (now - issuedAt > CHALLENGE_TTL_MS || issuedAt > now + 5000) {
    return { ok: false, provider: "builtin", error: "Verification challenge expired. Please refresh and try again." };
  }
  if (now - issuedAt < MIN_HUMAN_DELAY_MS) {
    return { ok: false, provider: "builtin", error: "Submitted too quickly. Please wait a second and try again." };
  }
  if (usedNonces.has(id)) {
    return { ok: false, provider: "builtin", error: "Verification challenge already used. Please solve a new check." };
  }

  const expectedDigest = signChallengeDigest(id, rawAnswer, issuedAt, submission.purpose);
  const actualBuf = Buffer.from(digest, "utf8");
  const expectedBuf = Buffer.from(expectedDigest, "utf8");
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    return { ok: false, provider: "builtin", error: "Incorrect verification answer. Please try again." };
  }

  recordUsedNonce(id);
  return { ok: true, provider: "builtin" };
}

export function clearChallengeNoncesForTest() {
  usedNonces.clear();
  ipBuckets.clear();
}

const PREFLIGHT_PASS_TTL_MS = 2 * 60 * 1000;

/**
 * Short-lived HMAC ticket returned by /api/auth/register-preflight after human
 * verification succeeds, allowing the registration flow's automatic follow-up
 * sign-in/account-recovery check for the same email within 2 minutes without
 * forcing the user to solve a second CAPTCHA.
 */
export function issueRegistrationSignInPass(email: string, nowMs = Date.now()): string {
  const cleanEmail = email.trim().toLowerCase();
  const id = randomBytes(10).toString("hex");
  const digest = createHmac("sha256", getSigningSecret())
    .update(`reg-pass-v1:${id}:${cleanEmail}:${nowMs}`)
    .digest("hex");
  return Buffer.from(JSON.stringify({ id, email: cleanEmail, issuedAt: nowMs, digest }), "utf8").toString("base64url");
}

export function verifyRegistrationSignInPass(passToken: string, email: string, nowMs = Date.now()): boolean {
  const cleanEmail = email.trim().toLowerCase();
  let parsed: { id?: unknown; email?: unknown; issuedAt?: unknown; digest?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(passToken, "base64url").toString("utf8"));
  } catch {
    return false;
  }
  const id = typeof parsed.id === "string" ? parsed.id : "";
  const tokenEmail = typeof parsed.email === "string" ? parsed.email : "";
  const issuedAt = typeof parsed.issuedAt === "number" ? parsed.issuedAt : 0;
  const digest = typeof parsed.digest === "string" ? parsed.digest : "";
  if (!id || !issuedAt || !digest || tokenEmail !== cleanEmail) return false;
  if (nowMs - issuedAt > PREFLIGHT_PASS_TTL_MS || issuedAt > nowMs + 5000) return false;
  if (usedNonces.has(`regpass:${id}`)) return false;

  const expected = createHmac("sha256", getSigningSecret())
    .update(`reg-pass-v1:${id}:${cleanEmail}:${issuedAt}`)
    .digest("hex");
  const a = Buffer.from(digest, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  recordUsedNonce(`regpass:${id}`);
  return true;
}
