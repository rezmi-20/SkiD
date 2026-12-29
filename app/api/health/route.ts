import { NextResponse } from "next/server";
import {
  aiAssistEnabled,
  aiCircuitState,
  aiProviderConfigured,
} from "@/lib/ai-assist";

/**
 * Shallow health/status endpoint for provider-failure visibility.
 *
 * Reports which external providers are configured (never their secret
 * values) so an operator can see at a glance what would degrade if a
 * provider failed. The application responding at all is the liveness signal;
 * `status: "degraded"` means some non-critical provider is unavailable while
 * the core service continues.
 */
export async function GET() {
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
      checkedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
