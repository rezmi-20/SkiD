/** Map a payment/job status string to a money-state timeline position.
 * 0 agreed · 1 paid & held · 2 work in progress · 3 confirm · 4 released.
 * Disputed/frozen money sits at confirm with a danger tone. */
export function moneyStateIndex(
  status: string | null | undefined,
): { index: number; tone: "default" | "danger" } {
  const s = String(status || "").toLowerCase();
  if (["disputed", "dispute", "frozen", "held_dispute", "chargeback"].includes(s))
    return { index: 3, tone: "danger" };
  if (["released", "paid", "closed", "completed", "refunded"].includes(s))
    return { index: 4, tone: "default" };
  if (["completion_requested", "payment_pending", "pending_verification", "awaiting"].includes(s))
    return { index: 3, tone: "default" };
  if (["active", "in_progress", "accepted"].includes(s)) return { index: 2, tone: "default" };
  if (["held", "initiated", "pending"].includes(s)) return { index: 1, tone: "default" };
  return { index: 0, tone: "default" };
}
