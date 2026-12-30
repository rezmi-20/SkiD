export type GoogleOAuthIntent = "client" | "worker";

type StartGoogleOAuthOptions = {
  intent?: GoogleOAuthIntent;
  errorPath: string;
};

type StartGoogleOAuthResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Starts the Google OAuth flow directly against `/api/auth/sign-in/social`
 * so server error codes and messages are preserved instead of collapsing into
 * generic client wrapper errors.
 */
export async function startGoogleOAuth({
  intent,
  errorPath,
}: StartGoogleOAuthOptions): Promise<StartGoogleOAuthResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return {
      ok: false,
      error: "You are offline. Connect to the internet to continue with Google.",
    };
  }

  const origin = window.location.origin;
  const callbackURL = intent
    ? `${origin}/auth/callback?intent=${encodeURIComponent(intent)}`
    : `${origin}/auth/callback`;
  const errorCallbackURL = `${origin}${errorPath}${errorPath.includes("?") ? "&" : "?"}error=google`;

  try {
    const res = await fetch("/api/auth/sign-in/social", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        provider: "google",
        callbackURL,
        errorCallbackURL,
      }),
    });

    const data = (await res.json().catch(() => null)) as {
      url?: string;
      message?: string;
      error?: string;
      code?: string;
    } | null;

    if (!res.ok) {
      const code = String(data?.code || "").toUpperCase();
      const rawMessage = String(data?.message || data?.error || "").trim();

      if (code === "INVALID_CALLBACKURL" || /invalid callbackurl/i.test(rawMessage)) {
        return {
          ok: false,
          error:
            "Google sign-in is only enabled on authorized DireSkill domains (such as dire-skill.vercel.app or localhost:3000).",
        };
      }
      if (res.status === 502 || res.status === 503) {
        return {
          ok: false,
          error: rawMessage || "Google sign-in service is temporarily unavailable. Please try again shortly.",
        };
      }
      return {
        ok: false,
        error: rawMessage || `Google sign-in could not start (HTTP ${res.status}). Please try again.`,
      };
    }

    if (!data?.url || typeof data.url !== "string") {
      return {
        ok: false,
        error: "Google sign-in did not return an authorization link. Please try again.",
      };
    }

    window.location.assign(data.url);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err || "");
    if (/fetch|network/i.test(message)) {
      return {
        ok: false,
        error: "Network error while starting Google sign-in. Check your connection and try again.",
      };
    }
    return {
      ok: false,
      error: message || "Google sign-in could not start. Please try again.",
    };
  }
}

/**
 * Translates OAuth / callback error query codes into user-friendly text.
 */
export function describeOAuthErrorCode(
  errorCode: string | null,
  errorDescription?: string | null,
): string | null {
  if (!errorCode) return null;
  const code = errorCode.trim().toLowerCase();
  const detail = (errorDescription || "").trim();

  switch (code) {
    case "access_denied":
      return "Google sign-in was cancelled. Click Continue with Google to try again.";
    case "state_mismatch":
    case "please_restart_the_process":
    case "session_challenge_cookie_not_found":
      return "Your Google sign-in session expired. Please click Continue with Google again.";
    case "google_exchange":
    case "no_session":
      return "Google verification returned, but your session could not be finalized. Please try again.";
    case "unable_to_create_user":
      return "Could not create your Google account profile. Please try again or register with email.";
    case "callback_error":
      return "Something interrupted the return from Google. Please try again.";
    case "unknown_role":
      return "Your account needs to finish profile setup before signing in.";
    case "google":
      return detail || "Google sign-in could not finish. Please try again.";
    default:
      return detail || null;
  }
}
