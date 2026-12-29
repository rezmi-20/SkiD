import { NextResponse } from "next/server";
import { getAdminPrincipal } from "@/lib/admin-authorization";
import {
  aiAssistEnabled,
  aiCircuitState,
  aiProviderConfigured,
} from "@/lib/ai-assist";
import { recaptchaConfigured, turnstileConfigured } from "@/lib/human-verification";

export const dynamic = "force-dynamic";

/**
 * Shallow liveness endpoint for public monitoring + detailed provider readiness
 * for authenticated active administrators only (zero secrets disclosed).
 */
export async function GET() {
  const admin = await getAdminPrincipal().catch(() => null);
  const checkedAt = new Date().toISOString();

  if (!admin) {
    return NextResponse.json(
      { status: "ok", checkedAt },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const providers = {
    database: Boolean(process.env.DATABASE_URL?.trim()),
    auth: Boolean(process.env.NEON_AUTH_BASE_URL?.trim()),
    payments: Boolean(process.env.CHAPA_SECRET_KEY?.trim()),
    uploads: Boolean(
      process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
        process.env.CLOUDINARY_API_KEY?.trim() &&
        process.env.CLOUDINARY_API_SECRET?.trim(),
    ),
    ai: aiAssistEnabled() && aiProviderConfigured(),
    captcha: recaptchaConfigured()
      ? "recaptcha+builtin"
      : turnstileConfigured()
        ? "turnstile+builtin"
        : "builtin",
  };

  const degraded =
    !providers.database ||
    !providers.auth ||
    !providers.payments ||
    !providers.uploads ||
    aiCircuitState() === "open";

  return NextResponse.json(
    {
      status: degraded ? "degraded" : "ok",
      providers,
      ai: {
        enabled: aiAssistEnabled(),
        configured: aiProviderConfigured(),
        circuit: aiCircuitState(),
        fallback: "local",
      },
      checkedAt,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
