import { getNeonSessionFromCookies } from "@/lib/auth/session-cookie";
import { isAuthSessionUnavailableError } from "@/lib/auth/session-cookie";
import { exchangeNeonOAuthSession, needsOAuthSessionExchange } from "@/lib/auth/oauth-exchange";
import { ADMIN_SESSION_COOKIE, verifyAdminSessionCookieValue } from "@/lib/admin-session";
import { NextResponse, NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { recaptchaConfigured, turnstileConfigured } from "@/lib/human-verification";

function getAllowedOrigins(req: NextRequest) {
  const configured = (process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const envOrigins = [process.env.NEXT_PUBLIC_APP_URL, process.env.BASE_URL]
    .filter(Boolean)
    .map((value) => String(value).trim());

  return new Set([...configured, ...envOrigins, req.nextUrl.origin]);
}

function applyCorsHeaders(req: NextRequest, res: NextResponse) {
  const origin = req.headers.get("origin");
  if (!origin) return res;

  const allowedOrigins = getAllowedOrigins(req);
  if (!allowedOrigins.has(origin)) return res;

  res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Access-Control-Allow-Credentials", "true");
  res.headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  res.headers.set("Vary", "Origin");
  return res;
}

function createPageSecurity(req: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const captchaScripts = [
    recaptchaConfigured() ? "https://www.google.com https://www.gstatic.com" : "",
    turnstileConfigured() ? "https://challenges.cloudflare.com" : "",
  ].filter(Boolean).join(" ");
  const captchaFrames = [
    recaptchaConfigured() ? "https://www.google.com https://recaptcha.google.com" : "",
    turnstileConfigured() ? "https://challenges.cloudflare.com" : "",
  ].filter(Boolean).join(" ");
  const scriptExtras = captchaScripts ? ` ${captchaScripts}` : "";
  const frameExtras = captchaFrames ? ` ${captchaFrames}` : "";
  const contentSecurityPolicy = isDev
    ? [
        "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:",
        "script-src 'self' 'unsafe-eval' 'unsafe-inline' data: blob: https:",
        "worker-src 'self' blob:",
        "manifest-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data: blob: https:",
        "font-src 'self' data: https://fonts.gstatic.com",
        "connect-src 'self' https: http: ws: wss:",
        "media-src 'self' blob: https:",
        `frame-src 'self' blob:${frameExtras}`,
      ].join("; ")
    : [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${scriptExtras}`,
        "worker-src 'self'",
        "manifest-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data: blob: https:",
        "font-src 'self' data: https://fonts.gstatic.com",
        "connect-src 'self' https:",
        "media-src 'self' blob: https:",
        `frame-src 'self' blob:${frameExtras}`,
        "frame-ancestors 'none'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join("; ");

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", contentSecurityPolicy);

  return {
    next() {
      const response = NextResponse.next({ request: { headers: requestHeaders } });
      response.headers.set("Content-Security-Policy", contentSecurityPolicy);
      return response;
    },
    apply(response: NextResponse) {
      response.headers.set("Content-Security-Policy", contentSecurityPolicy);
      return response;
    },
  };
}

// Every API prefix that requires a signed-in user (or an active admin on
// shared asset/case endpoints). Handlers still enforce role and ownership.
const PROTECTED_API_PREFIXES = [
  "/api/admin",
  "/api/ai",
  "/api/appeals",
  "/api/auth/social-profile",
  "/api/clients",
  "/api/contracts",
  "/api/conversations",
  "/api/create-subaccount",
  "/api/disputes",
  "/api/initialize-payment",
  "/api/jobs",
  "/api/list-banks",
  "/api/location",
  "/api/messages",
  "/api/notifications",
  "/api/payments",
  "/api/private-upload",
  "/api/ratings",
  "/api/support",
  "/api/upload",
  "/api/worker",
  "/api/workers",
];

const ADMIN_SHARED_API_PREFIXES = [
  "/api/ai",
  "/api/appeals",
  "/api/clients",
  "/api/contracts",
  "/api/disputes",
  "/api/payments",
  "/api/private-upload",
  "/api/support",
  "/api/workers",
];

function isPublicApiRoute(req: NextRequest, pathname: string) {
  if (req.method !== "GET") return false;
  if (pathname === "/api/community/posts") return true;
  if (pathname === "/api/workers") return true;
  if (/^\/api\/workers\/[^/]+$/.test(pathname)) return true;
  return false;
}

async function getAccountState(userId?: string | null) {
  if (!userId) return { authAccountActive: false, userRow: null as any };
  try {
    const authRows = await sql`
      SELECT nu.id
      FROM neon_auth.user nu
      WHERE nu.id = ${userId}
        AND EXISTS (
          SELECT 1
          FROM neon_auth.session ns
          WHERE ns."userId" = nu.id
            AND ns."expiresAt" > NOW()
        )
      LIMIT 1
    `;
    if (!authRows || authRows.length === 0) {
      return { authAccountActive: false, userRow: null as any };
    }
    const rows = await sql`
      SELECT role, email, is_suspended, admin_role, admin_status, admin_activation_required
      FROM users
      WHERE id = ${userId}
      LIMIT 1
    `;
    return { authAccountActive: true, userRow: rows[0] ?? null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/admin_role|admin_status|admin_activation_required/i.test(message)) throw error;
    const rows = await sql`
      SELECT role, email, is_suspended
      FROM users
      WHERE id = ${userId}
      LIMIT 1
    `;
    return { authAccountActive: true, userRow: rows[0] ?? null };
  }
}

function isActiveAdminAccount(accountState: any) {
  if (!accountState) return false;
  return accountState.admin_status === "active" && !accountState.admin_activation_required;
}

function isActivationRequiredAdminAccount(accountState: any) {
  if (!accountState) return false;
  return accountState.admin_activation_required || accountState.admin_status === "activation_required";
}

async function getAdminEmployeeState(req: NextRequest) {
  const session = await verifyAdminSessionCookieValue(req.cookies.get(ADMIN_SESSION_COOKIE)?.value);
  if (!session?.adminId) return null;
  const rows = await sql`
    SELECT id, admin_employee_id, admin_role, admin_status, admin_activation_required, session_version
    FROM admin_employees
    WHERE id = ${session.adminId}
    LIMIT 1
  `;
  const account = rows[0] ?? null;
  if (!account) return null;
  if (Number(account.session_version || 0) !== Number(session.sessionVersion || 0)) return null;
  return account;
}

function suspendedLoginUrl(req: NextRequest) {
  const url = new URL("/login", req.url);
  url.searchParams.set("error", "suspended");
  return url;
}

const PUBLIC_PWA_PATHS = new Set([
  "/favicon.ico",
  "/sw.js",
  "/site.webmanifest",
  "/manifest.webmanifest",
  "/offline.html",
]);

function clearAuthCookiesOnResponse(req: NextRequest, res: NextResponse) {
  const authCookieNames = [
    "__Secure-neon-auth.session_token",
    "neon-auth.session_token",
    "neon-auth.local.session_data",
    "__Secure-neon-auth.session_data",
    "neon-auth.session_data",
    "neon-auth.session_challange",
    "__Secure-neon-auth.session_challange",
    "neon-auth.session_challenge",
    "__Secure-neon-auth.session_challenge",
    "better-auth.session_token",
    "__Secure-better-auth.session_token",
    "better-auth.session_data",
    "__Secure-better-auth.session_data",
    "better-auth.dont_remember",
  ];
  for (const cookie of req.cookies.getAll()) {
    const n = cookie.name;
    if ((n.includes("neon-auth") || n.includes("better-auth") || n.includes("session")) && !n.includes("admin")) {
      authCookieNames.push(n);
    }
  }
  for (const name of Array.from(new Set(authCookieNames))) {
    res.cookies.set(name, "", {
      maxAge: 0,
      expires: new Date(0),
      path: "/",
      secure: true,
    });
    res.headers.append(
      "Set-Cookie",
      `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; SameSite=Lax`
    );
  }
}

export default async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/_next/") || PUBLIC_PWA_PATHS.has(pathname)) {
    return NextResponse.next();
  }
  const isApiRoute = pathname.startsWith("/api/");

  if (isApiRoute) {
    if (req.method === "OPTIONS") {
      return applyCorsHeaders(req, new NextResponse(null, { status: 204 }));
    }

    const isProtectedApiRoute =
      !isPublicApiRoute(req, pathname) &&
      PROTECTED_API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
    if (isProtectedApiRoute) {
      try {
        const isActivationApi = pathname.startsWith("/api/admin/activation");
        const isAdminSignOutApi = pathname === "/api/admin/sign-out";
        if (pathname.startsWith("/api/admin")) {
          const adminState = await getAdminEmployeeState(req);
          if (isAdminSignOutApi) {
            return applyCorsHeaders(req, NextResponse.next());
          }
          if (isActivationApi && !isActivationRequiredAdminAccount(adminState)) {
            return applyCorsHeaders(req, NextResponse.json({ error: "Activation-required administrator access is required." }, { status: 403 }));
          }
          if (!isActivationApi && !isActiveAdminAccount(adminState)) {
            return applyCorsHeaders(
              req,
              NextResponse.json({ error: "Active administrator access is required." }, { status: 403 }),
            );
          }
        } else {
          const session = await getNeonSessionFromCookies(req.cookies);
          if (session?.user?.id) {
            const accountState = await getAccountState(session.user.id);
            if (!accountState.authAccountActive) {
              return applyCorsHeaders(
                req,
                NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
              );
            }
            if (accountState.userRow?.is_suspended) {
              return applyCorsHeaders(
                req,
                NextResponse.json({ error: "This account is suspended." }, { status: 403 }),
              );
            }
          } else {
            const allowsAdminSession = ADMIN_SHARED_API_PREFIXES.some(
              (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
            );
            const adminState = allowsAdminSession ? await getAdminEmployeeState(req) : null;
            if (!allowsAdminSession || !isActiveAdminAccount(adminState)) {
              return applyCorsHeaders(
                req,
                NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
              );
            }
          }
        }
      } catch (apiError) {
        if (isAuthSessionUnavailableError(apiError)) {
          return applyCorsHeaders(
            req,
            NextResponse.json(
              { error: "Authentication service temporarily unavailable. Please refresh and try again." },
              { status: 503 },
            ),
          );
        }
        console.error("[PROXY_API_ACCOUNT_STATE_ERROR]", apiError instanceof Error ? apiError.name : "UnknownError");
        return applyCorsHeaders(
          req,
          NextResponse.json(
            { error: "Unable to verify account status. Please refresh and try again." },
            { status: 503 },
          ),
        );
      }
    }

    return applyCorsHeaders(req, NextResponse.next());
  }

  const pageSecurity = createPageSecurity(req);

  try {
    if (!pathname.startsWith("/admin") && needsOAuthSessionExchange(req)) {
      const oauthRedirect = await exchangeNeonOAuthSession(req);
      if (oauthRedirect) {
        return pageSecurity.apply(oauthRedirect);
      }
    }

    const session = await getNeonSessionFromCookies(req.cookies);
    let isLoggedIn = !!session?.user;
    const user = session?.user as any;

    const isAuthPage = pathname === "/login" || pathname.startsWith("/register") || pathname === "/otp-verification";
    const isAdminLoginPage = pathname === "/admin/login";
    const isClientArea = pathname.startsWith("/client");
    const isWorkerArea = pathname.startsWith("/worker");
    const isAdminArea = pathname.startsWith("/admin");
    const isSharedProtectedArea = pathname.startsWith("/contracts/");
    const isProtectedPage = isClientArea || isWorkerArea || isAdminArea || isSharedProtectedArea;

    const isLogout = isAuthPage && (req.nextUrl.searchParams.get("logout") === "1" || req.nextUrl.searchParams.has("logout"));
    if (isLogout) {
      const res = pageSecurity.next();
      clearAuthCookiesOnResponse(req, res);
      return res;
    }

    if (isAdminArea) {
      const adminState = await getAdminEmployeeState(req);
      const isAdminLogout = isAdminLoginPage && (req.nextUrl.searchParams.get("logout") === "1" || req.nextUrl.searchParams.has("logout"));
      if (isAdminLogout) {
        const res = pageSecurity.next();
        res.cookies.set(ADMIN_SESSION_COOKIE, "", {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 0,
          expires: new Date(0),
        });
        res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
        res.headers.set("Pragma", "no-cache");
        return res;
      }
      if (isAdminLoginPage && isActiveAdminAccount(adminState)) {
        return pageSecurity.apply(NextResponse.redirect(new URL("/admin/dashboard", req.url)));
      }
      if (isAdminLoginPage && isActivationRequiredAdminAccount(adminState)) {
        return pageSecurity.apply(NextResponse.redirect(new URL("/admin/activate", req.url)));
      }
      if (!isAdminLoginPage && isActivationRequiredAdminAccount(adminState)) {
        if (pathname !== "/admin/activate") return pageSecurity.apply(NextResponse.redirect(new URL("/admin/activate", req.url)));
      } else if (!isAdminLoginPage && pathname !== "/admin/activate" && !isActiveAdminAccount(adminState)) {
        return pageSecurity.apply(NextResponse.redirect(new URL("/admin/login", req.url)));
      } else if (pathname === "/admin/activate" && isActiveAdminAccount(adminState)) {
        return pageSecurity.apply(NextResponse.redirect(new URL("/admin/dashboard", req.url)));
      }
      const res = pageSecurity.next();
      res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
      res.headers.set("Pragma", "no-cache");
      return res;
    }

    if (!isLoggedIn && (isClientArea || isWorkerArea)) {
      return pageSecurity.apply(NextResponse.redirect(new URL("/login", req.url)));
    }

    if (!isLoggedIn && isSharedProtectedArea) {
      return pageSecurity.apply(NextResponse.redirect(new URL("/login", req.url)));
    }

    let accountState = null;
    let evictedStaleSession = false;
    if (isLoggedIn) {
      const checked = await getAccountState(user.id);
      if (!checked.authAccountActive) {
        isLoggedIn = false;
        evictedStaleSession = true;
      } else {
        accountState = checked.userRow;
        if (accountState?.is_suspended && isProtectedPage) {
          return pageSecurity.apply(NextResponse.redirect(suspendedLoginUrl(req)));
        }
      }
    }

    if (evictedStaleSession) {
      if (isClientArea || isWorkerArea || isSharedProtectedArea || pathname === "/complete-profile") {
        const redirectRes = pageSecurity.apply(NextResponse.redirect(new URL("/login", req.url)));
        clearAuthCookiesOnResponse(req, redirectRes);
        return redirectRes;
      }
      const nextRes = pageSecurity.next();
      clearAuthCookiesOnResponse(req, nextRes);
      return nextRes;
    }

    if (!isLoggedIn && pathname === "/complete-profile") {
      return pageSecurity.apply(NextResponse.redirect(new URL("/login", req.url)));
    }

    // Signup and login can establish a session before email verification.
    // Keep unverified users on the OTP screen instead of sending them into
    const isUnverifiedOtpFlow =
      pathname === "/otp-verification" &&
      (!user?.emailVerified || req.nextUrl.searchParams.has("email") || req.nextUrl.searchParams.has("phone"));
    if (isLoggedIn && isAuthPage && !isLogout && !isUnverifiedOtpFlow) {
      const dbRole = accountState?.role;
      if (accountState?.is_suspended) return pageSecurity.next();
      if (dbRole === "client") return pageSecurity.apply(NextResponse.redirect(new URL("/client/dashboard", req.url)));
      if (dbRole === "worker") return pageSecurity.apply(NextResponse.redirect(new URL("/worker/dashboard", req.url)));
    }

    return pageSecurity.next();
  } catch (error) {
    console.error("[PROXY_ERROR]", error instanceof Error ? error.name : "UnknownError");
    if (pathname.startsWith("/client") || pathname.startsWith("/worker") || pathname.startsWith("/admin")) {
      if (isAuthSessionUnavailableError(error)) {
        return pageSecurity.apply(new NextResponse("Authentication service temporarily unavailable. Please refresh and try again.", {
          status: 503,
        }));
      }
      return pageSecurity.apply(new NextResponse("Unable to verify access. Please refresh and try again.", {
        status: 503,
      }));
    }
    return pageSecurity.next();
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_next/hmr|favicon\\.ico|sw\\.js|site\\.webmanifest|manifest\\.webmanifest|offline\\.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
