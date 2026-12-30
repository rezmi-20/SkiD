import { SignJWT } from "jose";
import { parseCookies, parseSetCookieHeader } from "better-auth/cookies";
import { NextRequest, NextResponse } from "next/server";

const SESSION_VERIFIER_PARAM = "neon_auth_session_verifier";
const DEFAULT_SESSION_DATA_TTL_SECONDS = 60 * 60 * 24 * 7;

function getSessionDataTtlSeconds() {
  const configured = process.env.NEON_AUTH_SESSION_DATA_TTL_SECONDS;
  if (!configured) return DEFAULT_SESSION_DATA_TTL_SECONDS;
  const parsed = Number(configured);
  if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  return DEFAULT_SESSION_DATA_TTL_SECONDS;
}

function resolvePublicOrigin(req: NextRequest): string {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.headers.get("host")?.split(",")[0]?.trim();
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto || (req.nextUrl.protocol === "https:" ? "https" : "http");
  if (host) {
    return `${proto}://${host}`;
  }
  return req.nextUrl.origin;
}

function serializeSetCookie(cookie: {
  name: string;
  value: string;
  path?: string;
  domain?: string;
  maxAge?: number;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
}) {
  let result = `${cookie.name}=${encodeURIComponent(cookie.value)}`;
  if (cookie.path) result += `; Path=${cookie.path}`;
  if (cookie.domain) result += `; Domain=${cookie.domain}`;
  if (cookie.maxAge !== undefined) result += `; Max-Age=${cookie.maxAge}`;
  if (cookie.expires) result += `; Expires=${cookie.expires.toUTCString()}`;
  if (cookie.httpOnly) result += "; HttpOnly";
  if (cookie.secure) result += "; Secure";
  if (cookie.sameSite) {
    const sameSite = cookie.sameSite.charAt(0).toUpperCase() + cookie.sameSite.slice(1).toLowerCase();
    result += `; SameSite=${sameSite}`;
  }
  return result;
}

function extractNeonAuthCookies(req: NextRequest) {
  return req.cookies
    .getAll()
    .filter((c) => c.name.includes("neon-auth") || c.name.includes("better-auth"))
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ");
}

export function needsOAuthSessionExchange(req: NextRequest): boolean {
  if (!req.nextUrl.searchParams.has(SESSION_VERIFIER_PARAM)) {
    return false;
  }
  return req.cookies
    .getAll()
    .some((c) => c.name.includes("session_challange") || c.name.includes("session_challenge"));
}

function expireChallengeCookies(req: NextRequest, res: NextResponse, isHttps: boolean) {
  for (const reqCookie of req.cookies.getAll()) {
    if (reqCookie.name.includes("session_challange") || reqCookie.name.includes("session_challenge")) {
      res.headers.append(
        "Set-Cookie",
        serializeSetCookie({
          name: reqCookie.name,
          value: "",
          path: "/",
          maxAge: 0,
          expires: new Date(0),
          httpOnly: true,
          secure: isHttps || reqCookie.name.startsWith("__Secure-"),
          sameSite: "lax",
        }),
      );
    }
  }
}

function buildFailedOAuthRedirect(req: NextRequest, publicOrigin: string, isHttps: boolean, code: string) {
  const intent = req.nextUrl.searchParams.get("intent");
  const targetPath =
    intent === "client"
      ? "/register/client"
      : intent === "worker"
        ? "/register/worker"
        : "/login";
  const targetUrl = new URL(targetPath, publicOrigin);
  targetUrl.searchParams.set("error", code);
  const res = NextResponse.redirect(targetUrl);
  expireChallengeCookies(req, res, isHttps);
  return res;
}

function parseSessionPayload(json: unknown) {
  if (!json || typeof json !== "object") return null;
  const data = json as { session?: Record<string, unknown>; user?: Record<string, unknown> };
  if (!data.session || !data.user) return null;
  const expiresAt = new Date(String(data.session.expiresAt || ""));
  const createdAt = new Date(String(data.session.createdAt || ""));
  const updatedAt = new Date(String(data.session.updatedAt || ""));
  const userCreatedAt = new Date(String(data.user.createdAt || ""));
  const userUpdatedAt = new Date(String(data.user.updatedAt || ""));
  if (Number.isNaN(expiresAt.getTime())) return null;

  return {
    session: {
      ...data.session,
      expiresAt,
      createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
      updatedAt: Number.isNaN(updatedAt.getTime()) ? new Date() : updatedAt,
    },
    user: {
      ...data.user,
      createdAt: Number.isNaN(userCreatedAt.getTime()) ? new Date() : userCreatedAt,
      updatedAt: Number.isNaN(userUpdatedAt.getTime()) ? new Date() : userUpdatedAt,
    },
  };
}

async function mintSignedSessionDataCookies(
  sessionTokenCookie: string,
  baseUrl: string,
  cookieSecret: string,
  origin: string,
  isHttps: boolean,
): Promise<string[]> {
  const eqIndex = sessionTokenCookie.indexOf("=");
  if (eqIndex <= 0) return [];
  const cookieName = sessionTokenCookie.slice(0, eqIndex).trim();
  const cookieValue = sessionTokenCookie.slice(eqIndex + 1).trim();
  if (!cookieName || !cookieValue || !cookieName.includes("session_token")) {
    return [];
  }

  const getSessionRes = await fetch(`${baseUrl}/get-session`, {
    headers: {
      Origin: origin,
      Cookie: `${cookieName}=${encodeURIComponent(cookieValue)}`,
      "x-neon-auth-middleware": "true",
    },
    signal: AbortSignal.timeout(4000),
  }).catch(() => null);

  if (!getSessionRes?.ok) return [];
  const rawJson = await getSessionRes.json().catch(() => null);
  const parsed = parseSessionPayload(rawJson);
  if (!parsed?.session || !parsed.user) return [];

  const ttlSeconds = getSessionDataTtlSeconds();
  const expiresAtMs = Math.min(parsed.session.expiresAt.getTime(), Date.now() + ttlSeconds * 1000);
  const maxAge = Math.max(1, Math.floor((expiresAtMs - Date.now()) / 1000));
  const encodedSecret = new TextEncoder().encode(cookieSecret);

  const signedJwt = await new SignJWT(parsed)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAtMs / 1000))
    .setSubject(String((parsed.user as Record<string, unknown>).id || "anonymous"))
    .sign(encodedSecret);

  const targets = isHttps
    ? ["__Secure-neon-auth.session_data", "neon-auth.local.session_data"]
    : ["neon-auth.local.session_data"];

  return targets.map((targetName) =>
    serializeSetCookie({
      name: targetName,
      value: signedJwt,
      path: "/",
      httpOnly: true,
      secure: isHttps || targetName.startsWith("__Secure-"),
      sameSite: "lax",
      maxAge,
    }),
  );
}

/**
 * Exchanges Neon Auth's temporary `?neon_auth_session_verifier=` + `session_challange`
 * OAuth handshake into real session cookies and redirects cleanly with `intent` preserved.
 */
export async function exchangeNeonOAuthSession(req: NextRequest): Promise<NextResponse | null> {
  if (!needsOAuthSessionExchange(req)) return null;

  const baseUrl = process.env.NEON_AUTH_BASE_URL?.replace(/\/+$/, "");
  const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!baseUrl || !cookieSecret) return null;

  const publicOrigin = resolvePublicOrigin(req);
  const isHttps = publicOrigin.startsWith("https://") || req.nextUrl.protocol === "https:";

  const upstreamUrl = new URL(`${baseUrl}/get-session`);
  upstreamUrl.search = req.nextUrl.search;

  // Always forward the app's own public origin — never an external Google/Neon referer.
  const upstreamHeaders = new Headers();
  upstreamHeaders.set("Origin", publicOrigin);
  upstreamHeaders.set("Cookie", extractNeonAuthCookies(req));
  upstreamHeaders.set("x-neon-auth-middleware", "true");
  const userAgent = req.headers.get("user-agent");
  if (userAgent) upstreamHeaders.set("user-agent", userAgent);

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(upstreamUrl.toString(), {
      method: "GET",
      headers: upstreamHeaders,
      signal: AbortSignal.timeout(6000),
    });
  } catch (err) {
    console.error("[OAUTH_EXCHANGE_FETCH_ERROR]", err instanceof Error ? err.name : "UnknownError");
    return buildFailedOAuthRedirect(req, publicOrigin, isHttps, "google_exchange");
  }

  if (!upstreamRes.ok) {
    console.warn("[OAUTH_EXCHANGE_UPSTREAM_REJECTED]", upstreamRes.status);
    return buildFailedOAuthRedirect(req, publicOrigin, isHttps, "google_exchange");
  }

  const rawSetCookies = upstreamRes.headers.getSetCookie();
  if (rawSetCookies.length === 0) {
    return buildFailedOAuthRedirect(req, publicOrigin, isHttps, "google_exchange");
  }

  const redirectUrl = new URL(`${req.nextUrl.pathname}${req.nextUrl.search}`, publicOrigin);
  redirectUrl.searchParams.delete(SESSION_VERIFIER_PARAM);
  const redirectRes = NextResponse.redirect(redirectUrl);

  let sessionTokenCookieHeader: string | null = null;

  for (const headerValue of rawSetCookies) {
    const parsedCookies = parseSetCookieHeader(headerValue);
    for (const [cookieName, attrs] of parsedCookies.entries()) {
      const normalized = {
        name: cookieName,
        value: attrs.value,
        path: attrs.path || "/",
        maxAge: attrs["max-age"] ?? (attrs as Record<string, unknown>).maxAge as number | undefined,
        expires: attrs.expires,
        httpOnly: attrs.httponly ?? true,
        secure: isHttps ? (attrs.secure ?? true) : false,
        sameSite: "lax",
      };
      const serialized = serializeSetCookie(normalized);
      redirectRes.headers.append("Set-Cookie", serialized);

      // Mirror __Secure- session_token onto non-__Secure name on plain HTTP localhost so browser stores it
      if (!isHttps && cookieName.startsWith("__Secure-neon-auth.session_token")) {
        const localSerialized = serializeSetCookie({
          ...normalized,
          name: "neon-auth.session_token",
          secure: false,
        });
        redirectRes.headers.append("Set-Cookie", localSerialized);
      }

      if (cookieName.includes("session_token") && !(normalized.maxAge === 0)) {
        sessionTokenCookieHeader = `${cookieName}=${attrs.value}`;
      }
    }
  }

  if (sessionTokenCookieHeader) {
    const sessionDataCookies = await mintSignedSessionDataCookies(
      sessionTokenCookieHeader,
      baseUrl,
      cookieSecret,
      publicOrigin,
      isHttps,
    );
    for (const sc of sessionDataCookies) {
      redirectRes.headers.append("Set-Cookie", sc);
    }
  } else {
    // Try falling back to request cookies if session_token wasn't in Set-Cookie
    const reqCookieHeader = parseCookies(req.headers.get("cookie") || "");
    const existingToken = reqCookieHeader.get("__Secure-neon-auth.session_token") || reqCookieHeader.get("neon-auth.session_token");
    if (existingToken) {
      const sessionDataCookies = await mintSignedSessionDataCookies(
        `__Secure-neon-auth.session_token=${existingToken}`,
        baseUrl,
        cookieSecret,
        publicOrigin,
        isHttps,
      );
      for (const sc of sessionDataCookies) {
        redirectRes.headers.append("Set-Cookie", sc);
      }
    }
  }

  // Expire challenge cookies cleanly so auth/callback never treats them as a failed handshake
  expireChallengeCookies(req, redirectRes, isHttps);

  return redirectRes;
}
