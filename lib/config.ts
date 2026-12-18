export const PLATFORM_CONFIG = {
  COMMISSION_RATE: 0.05,
} as const;

/** The one account that has unrestricted control over all users and admins.
 * Configured via OWNER_SUPER_ADMIN_EMAIL so a personal address is not baked
 * into the codebase; unset means no account gets owner treatment. */
export const SUPER_ADMIN_EMAIL = (process.env.OWNER_SUPER_ADMIN_EMAIL || "").trim().toLowerCase();

/** Returns true only for the super admin account. */
export const isSuperAdmin = (email?: string | null): boolean =>
  Boolean(SUPER_ADMIN_EMAIL) &&
  typeof email === "string" &&
  email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;

export function isChapaTestMode(): boolean {
  if (typeof process === "undefined") return false;
  return Boolean(
    process.env.NEXT_PUBLIC_CHAPA_PUBLIC_KEY?.includes("TEST") ||
      process.env.CHAPA_SECRET_KEY?.includes("TEST"),
  );
}

/**
 * Returns the Chapa receipt URL for a verified Chapa internal reference ID
 * (e.g. `AP...`), never a merchant `tx_ref` (`DIRESKILL-...`).
 * Uses checkout.chapa.co in test mode, and chapa.link in live mode.
 */
export const getChapaReceiptUrl = (referenceId: string | null | undefined): string => {
  const ref = String(referenceId || "").trim();
  if (!ref || ref.startsWith("DIRESKILL-") || ref.startsWith("DS-")) return "";
  if (isChapaTestMode()) {
    return `https://checkout.chapa.co/checkout/test-payment-receipt/${encodeURIComponent(ref)}`;
  }
  return `https://chapa.link/payment-receipt/${encodeURIComponent(ref)}`;
};

/**
 * Resolves the safest receipt href for UI components: prefers our server
 * resolver (`/api/payments/[paymentId]/receipt`) which fetches Chapa's real
 * reference via verify API if missing, otherwise falls back to a verified Chapa reference URL.
 */
export function getPaymentReceiptHref(params: {
  paymentId?: string | null;
  chapaReference?: string | null;
}): string {
  const paymentId = String(params.paymentId || "").trim();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(paymentId);
  if (isUuid) {
    return `/api/payments/${paymentId}/receipt`;
  }
  return getChapaReceiptUrl(params.chapaReference);
}


