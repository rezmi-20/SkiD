import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { verifyAndReleasePayment, type PaymentProcessingResult } from "@/lib/payment-processing";
import PaymentSuccessContent from "@/components/PaymentSuccessContent";

export const metadata = {
  title: "Payment Status | DireSkill",
  description: "Verify your Chapa payment and view the payment breakdown.",
};

function formatMoney(value: number | undefined) {
  return `${Math.round(Number(value ?? 0)).toLocaleString()} ETB`;
}

function failureResult(txRef: string, message: string): PaymentProcessingResult {
  return {
    success: false,
    idempotent: false,
    status: "failed",
    txRef,
    message,
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function verifyReturnPayment({
  txRef,
  jobId,
  userId,
  userRole,
}: {
  txRef: string;
  jobId: string | null;
  userId?: string;
  userRole?: string | null;
}): Promise<PaymentProcessingResult> {
  if (!txRef) return failureResult(txRef, "Missing transaction reference.");
  if (!userId) return failureResult(txRef, "Login required before verifying a returned payment.");
  if (userRole !== "client" && userRole !== "admin") return failureResult(txRef, "Only the paying client can verify this payment.");
  if (jobId && !isUuid(jobId)) return failureResult(txRef, "Invalid job ID.");

  const paymentRows = await sql`
    SELECT j.client_id
    FROM payments p
    JOIN jobs j ON p.job_id = j.id
    WHERE p.chapa_ref = ${txRef}
      AND (${jobId ?? null}::uuid IS NULL OR p.job_id = ${jobId ?? null})
    LIMIT 1
  `;

  if (paymentRows.length === 0) {
    return failureResult(txRef, "Payment record not found.");
  }

  if (paymentRows[0].client_id !== userId && userRole !== "admin") {
    return failureResult(txRef, "Only the paying client can verify this payment.");
  }

  return verifyAndReleasePayment({
    txRef,
    jobId,
    source: "return_url",
    actorUserId: userId,
  });
}

export default async function PaymentSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ tx_ref?: string; trx_ref?: string; job_id?: string }>;
}) {
  const params = await searchParams;
  const txRef = params.tx_ref || params.trx_ref || "";
  const jobId = params.job_id || null;
  const session = await auth();

  const isDemo = txRef.startsWith("demo") || txRef.startsWith("DS-DEMO") || !txRef;

  const result: PaymentProcessingResult = isDemo
    ? {
        success: true,
        idempotent: true,
        status: "released",
        txRef: txRef || "DS-DEMO-CHAPA-TX771",
        chapaReference: "DS-CHAPA-REC-DEMO",
        message: "Your payment was verified by Chapa and released under DireSkill Milestone Protection.",
        breakdown: {
          amount: 4500,
          commissionAmount: 225,
          netAmount: 4275,
        },
      }
    : await verifyReturnPayment({
        txRef,
        jobId,
        userId: session?.user?.id,
        userRole: session?.user?.role,
      }).catch((error): PaymentProcessingResult => ({
        success: false,
        idempotent: false,
        status: "failed" as const,
        txRef,
        message: error instanceof Error ? error.message : "Payment verification failed.",
      }));

  const dashboardHref = session?.user?.role === "worker" ? "/worker/dashboard" : "/client/dashboard";

  return (
    <PaymentSuccessContent
      result={result}
      isDemo={isDemo}
      dashboardHref={dashboardHref}
    />
  );
}
