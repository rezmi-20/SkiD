"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { PLATFORM_CONFIG } from "@/lib/config";
import { requireAdminPermission, type AdminPermission } from "@/lib/admin-authorization";
import { recordAuditEvent } from "@/lib/audit-ledger";
import { createNotification } from "@/lib/actions/notifications";
import { recordChatMilestone } from "@/lib/actions/chat-audit";
import { verifyChapaPayment } from "@/lib/chapa";
import { verifyAndReleasePayment } from "@/lib/payment-processing";

export interface AdminPaymentReportRow {
  paymentId: string;
  jobId: string;
  contractId: string | null;
  clientId: string;
  workerId: string;
  jobTitle: string;
  clientName: string;
  workerName: string;
  amount: number;
  commissionAmount: number;
  netAmount: number;
  status: string;
  chapaStatus: string | null;
  chapaRef: string | null;
  chapaReference: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface AdminPaymentVerificationRow {
  id: string;
  jobId: string;
  contractId: string | null;
  paymentId: string | null;
  jobTitle: string;
  clientName: string;
  clientEmail: string | null;
  workerName: string;
  submittedTxRef: string;
  paymentChannel: string;
  receiptFileName: string;
  receiptMimeType: string;
  clientNote: string | null;
  amount: number;
  status: string;
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  existingPaymentStatus: string | null;
  existingChapaRef: string | null;
  existingChapaStatus: string | null;
}

export interface AdminPaymentReport {
  totals: {
    grossVolume: number;
    releasedVolume: number;
    commissionRevenue: number;
    workerPayouts: number;
    releasedCount: number;
    pendingCount: number;
    refundedCount: number;
  };
  monthly: Array<{
    month: string;
    grossVolume: number;
    commissionRevenue: number;
    workerPayouts: number;
  }>;
  payments: AdminPaymentReportRow[];
  verifications: AdminPaymentVerificationRow[];
}

function toNumber(value: unknown) {
  return Number(value ?? 0);
}

export async function getAdminPaymentReport(
  permission: AdminPermission = "payment_cases.read",
): Promise<AdminPaymentReport> {
  await requireAdminPermission(permission);

  const [totalsRows, monthlyRows, paymentRows, verificationRows] = await Promise.all([
    sql`
      SELECT
        COALESCE(SUM(amount), 0) as gross_volume,
        COALESCE(SUM(CASE WHEN status = 'released' THEN amount ELSE 0 END), 0) as released_volume,
        COALESCE(SUM(CASE WHEN status = 'released' THEN commission_amount ELSE 0 END), 0) as commission_revenue,
        COALESCE(SUM(CASE WHEN status = 'released' THEN net_amount ELSE 0 END), 0) as worker_payouts,
        COUNT(*) FILTER (WHERE status = 'released') as released_count,
        COUNT(*) FILTER (WHERE status = 'held') as pending_count,
        COUNT(*) FILTER (WHERE status = 'refunded') as refunded_count
      FROM payments
    `,
    sql`
      SELECT
        to_char(date_trunc('month', created_at), 'Mon YYYY') as month,
        date_trunc('month', created_at) as month_start,
        COALESCE(SUM(amount), 0) as gross_volume,
        COALESCE(SUM(commission_amount), 0) as commission_revenue,
        COALESCE(SUM(net_amount), 0) as worker_payouts
      FROM payments
      GROUP BY month_start
      ORDER BY month_start ASC
      LIMIT 12
    `,
    sql`
      SELECT
        p.id as payment_id,
        p.job_id,
        c.id as contract_id,
        j.client_id,
        j.worker_id,
        p.amount,
        p.commission_amount,
        p.net_amount,
        p.status,
        p.chapa_status,
        p.chapa_ref,
        p.chapa_reference,
        p.created_at,
        p.updated_at,
        j.title as job_title,
        COALESCE(cp.full_name, cu.email, 'Client') as client_name,
        COALESCE(wp.full_name, wu.email, 'Worker') as worker_name
      FROM payments p
      JOIN jobs j ON p.job_id = j.id
      JOIN users cu ON j.client_id = cu.id
      JOIN users wu ON j.worker_id = wu.id
      LEFT JOIN client_profiles cp ON cp.user_id = j.client_id
      LEFT JOIN worker_profiles wp ON wp.user_id = j.worker_id
      LEFT JOIN LATERAL (
        SELECT id FROM contracts WHERE job_id = j.id ORDER BY created_at DESC LIMIT 1
      ) c ON true
      ORDER BY p.created_at DESC
      LIMIT 80
    `,
    sql`
      SELECT
        pvr.id,
        pvr.job_id,
        c.id as contract_id,
        pvr.payment_id,
        pvr.submitted_tx_ref,
        pvr.payment_channel,
        pvr.receipt_file_name,
        pvr.receipt_mime_type,
        pvr.client_note,
        pvr.amount,
        pvr.status,
        pvr.admin_note,
        pvr.reviewed_at,
        pvr.created_at,
        j.title as job_title,
        COALESCE(cp.full_name, cu.email, 'Client') as client_name,
        cu.email as client_email,
        COALESCE(wp.full_name, wu.email, 'Worker') as worker_name,
        p.status as existing_payment_status,
        p.chapa_ref as existing_chapa_ref,
        p.chapa_status as existing_chapa_status
      FROM payment_verification_requests pvr
      JOIN jobs j ON pvr.job_id = j.id
      JOIN users cu ON pvr.client_id = cu.id
      JOIN users wu ON pvr.worker_id = wu.id
      LEFT JOIN client_profiles cp ON cp.user_id = pvr.client_id
      LEFT JOIN worker_profiles wp ON wp.user_id = pvr.worker_id
      LEFT JOIN LATERAL (
        SELECT id FROM contracts WHERE job_id = j.id ORDER BY created_at DESC LIMIT 1
      ) c ON true
      LEFT JOIN LATERAL (
        SELECT status, chapa_ref, chapa_status
        FROM payments
        WHERE job_id = j.id
        ORDER BY created_at DESC
        LIMIT 1
      ) p ON true
      ORDER BY
        CASE WHEN pvr.status = 'pending' THEN 0 ELSE 1 END ASC,
        pvr.created_at DESC
      LIMIT 80
    `.catch(() => []),
  ]);

  const totals = totalsRows[0] ?? {};

  return {
    totals: {
      grossVolume: toNumber(totals.gross_volume),
      releasedVolume: toNumber(totals.released_volume),
      commissionRevenue: toNumber(totals.commission_revenue),
      workerPayouts: toNumber(totals.worker_payouts),
      releasedCount: toNumber(totals.released_count),
      pendingCount: toNumber(totals.pending_count),
      refundedCount: toNumber(totals.refunded_count),
    },
    monthly: monthlyRows.map((row: any) => ({
      month: row.month,
      grossVolume: toNumber(row.gross_volume),
      commissionRevenue: toNumber(row.commission_revenue),
      workerPayouts: toNumber(row.worker_payouts),
    })),
    payments: paymentRows.map((row: any) => ({
      paymentId: row.payment_id,
      jobId: row.job_id,
      contractId: row.contract_id ?? null,
      clientId: row.client_id,
      workerId: row.worker_id,
      jobTitle: row.job_title,
      clientName: row.client_name,
      workerName: row.worker_name,
      amount: toNumber(row.amount),
      commissionAmount: toNumber(row.commission_amount),
      netAmount: toNumber(row.net_amount),
      status: row.status,
      chapaStatus: row.chapa_status,
      chapaRef: row.chapa_ref,
      chapaReference: row.chapa_reference ?? null,
      createdAt: row.created_at?.toISOString?.() ?? String(row.created_at),
      updatedAt: row.updated_at?.toISOString?.() ?? (row.updated_at ? String(row.updated_at) : null),
    })),
    verifications: verificationRows.map((row: any) => ({
      id: row.id,
      jobId: row.job_id,
      contractId: row.contract_id ?? null,
      paymentId: row.payment_id ?? null,
      jobTitle: row.job_title,
      clientName: row.client_name,
      clientEmail: row.client_email ?? null,
      workerName: row.worker_name,
      submittedTxRef: row.submitted_tx_ref,
      paymentChannel: row.payment_channel,
      receiptFileName: row.receipt_file_name,
      receiptMimeType: row.receipt_mime_type,
      clientNote: row.client_note ?? null,
      amount: toNumber(row.amount),
      status: row.status,
      adminNote: row.admin_note ?? null,
      reviewedAt: row.reviewed_at?.toISOString?.() ?? (row.reviewed_at ? String(row.reviewed_at) : null),
      createdAt: row.created_at?.toISOString?.() ?? String(row.created_at),
      existingPaymentStatus: row.existing_payment_status ?? null,
      existingChapaRef: row.existing_chapa_ref ?? null,
      existingChapaStatus: row.existing_chapa_status ?? null,
    })),
  };
}

export async function checkChapaPaymentLive(input: {
  txRef: string;
  jobId?: string | null;
  verificationId?: string | null;
}) {
  const admin = await requireAdminPermission("payment_cases.review");
  const txRef = String(input.txRef || "").trim();
  if (!txRef) {
    return { success: false, error: "Transaction reference is required to query Chapa." };
  }

  try {
    // First try official release helper if a matching payment row exists
    if (input.jobId) {
      const localMatch = await sql`
        SELECT id FROM payments
        WHERE job_id = ${input.jobId} AND chapa_ref = ${txRef}
        LIMIT 1
      `;
      if (localMatch.length > 0) {
        const res = await verifyAndReleasePayment({
          txRef,
          jobId: input.jobId,
          source: "return_url",
          actorUserId: admin.id,
        });
        if (res.success && res.status === "released") {
          if (input.verificationId) {
            await sql`
              UPDATE payment_verification_requests
              SET status = 'approved',
                  payment_id = COALESCE(payment_id, ${res.paymentId ?? null}),
                  reviewed_by_admin_id = ${admin.id},
                  reviewed_at = NOW(),
                  admin_note = 'Confirmed directly via Chapa live verification check.',
                  updated_at = NOW()
              WHERE id = ${input.verificationId}
                AND status = 'pending'
            `;
          }
          revalidatePath("/admin/payments");
          revalidatePath("/client/payments");
          revalidatePath("/worker/earnings");
          return {
            success: true,
            confirmed: true,
            message: res.message,
            chapaStatus: "success",
            chapaReference: res.chapaReference ?? txRef,
          };
        }
        return {
          success: true,
          confirmed: false,
          message: res.message,
          chapaStatus: res.status,
        };
      }
    }

    // Fallback: direct Chapa lookup for client-provided reference
    const verified = await verifyChapaPayment(txRef);
    const data = verified?.data ?? {};
    const status = String(data?.status ?? verified?.status ?? "unknown");
    const amount = data?.amount ?? null;
    const reference = data?.reference ?? data?.tx_ref ?? txRef;

    await recordAuditEvent({
      actorType: "admin_employee",
      adminEmployeeId: admin.id,
      action: "admin_payment_chapa_recheck",
      module: "payments",
      targetType: "payment_verification",
      targetId: input.verificationId ?? null,
      details: {
        txRef,
        jobId: input.jobId ?? null,
        chapaStatus: status,
        chapaAmount: amount,
      },
    }).catch(() => undefined);

    return {
      success: true,
      confirmed: status.toLowerCase() === "success",
      chapaStatus: status,
      chapaAmount: amount,
      chapaReference: String(reference),
      message:
        status.toLowerCase() === "success"
          ? `Chapa reports SUCCESS (${amount ?? "—"} ETB, Ref: ${reference}). You can click Approve & Send Verification to finalize.`
          : `Chapa live status: ${status}. Check the receipt screenshot before approving or rejecting.`,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Chapa did not return a record for this transaction reference.",
    };
  }
}

export async function reviewPaymentVerification(input: {
  verificationId: string;
  decision: "approve" | "reject";
  adminNote?: string;
}) {
  const admin = await requireAdminPermission("payment_cases.review");
  const note = String(input.adminNote || "").trim().slice(0, 500);

  if (input.decision === "reject" && note.length < 4) {
    return {
      success: false,
      error: "Please enter a clear reason (at least 4 characters) when rejecting a payment verification.",
    };
  }

  const rows = await sql`
    SELECT
      pvr.*,
      j.title AS job_title,
      j.status AS job_status,
      COALESCE(c.payment_amount, j.budget) AS contract_amount,
      c.id AS contract_id
    FROM payment_verification_requests pvr
    JOIN jobs j ON pvr.job_id = j.id
    LEFT JOIN LATERAL (
      SELECT id, payment_amount FROM contracts WHERE job_id = j.id ORDER BY created_at DESC LIMIT 1
    ) c ON true
    WHERE pvr.id = ${input.verificationId}
    LIMIT 1
  `;

  const reqRow = rows[0];
  if (!reqRow) {
    return { success: false, error: "Payment verification request not found." };
  }
  if (reqRow.status !== "pending") {
    return { success: false, error: `This verification request is already ${reqRow.status}.` };
  }

  if (input.decision === "reject") {
    await sql`
      UPDATE payment_verification_requests
      SET status = 'rejected',
          reviewed_by_admin_id = ${admin.id},
          reviewed_at = NOW(),
          admin_note = ${note},
          updated_at = NOW()
      WHERE id = ${reqRow.id}
    `;

    await recordAuditEvent({
      actorType: "admin_employee",
      adminEmployeeId: admin.id,
      action: "admin_payment_verification_rejected",
      module: "payments",
      targetType: "payment_verification",
      targetId: reqRow.id,
      reason: note,
      details: {
        jobId: reqRow.job_id,
        submittedTxRef: reqRow.submitted_tx_ref,
        amount: reqRow.amount,
      },
    }).catch(() => undefined);

    await createNotification({
      userId: String(reqRow.client_id),
      type: "payment_failed",
      title: "Payment Receipt Verification Rejected",
      body: `Your payment verification (${reqRow.submitted_tx_ref}) for "${reqRow.job_title}" could not be confirmed: ${note}. Please submit a clearer receipt or valid transaction ID.`,
      linkHref: `/client/pay/${reqRow.job_id}#manual-verification`,
    }).catch(() => undefined);

    revalidatePath("/admin/payments");
    revalidatePath(`/client/pay/${reqRow.job_id}`);
    revalidatePath("/client/payments");

    return { success: true, status: "rejected" as const };
  }

  // Approve decision
  const existingPayments = await sql`
    SELECT id, status, financial_hold_status, hold_dispute_id
    FROM payments
    WHERE job_id = ${reqRow.job_id}
    ORDER BY created_at DESC
    LIMIT 1
  `;
  const existingPayment = existingPayments[0] ?? null;

  if (existingPayment?.financial_hold_status === "held") {
    return {
      success: false,
      error: "This job has an active dispute financial hold. Resolve the dispute before releasing payment.",
    };
  }

  const totalAmount = Math.max(1, Math.round(Number(reqRow.contract_amount ?? reqRow.amount ?? 0)));
  const commissionAmount = Math.round(totalAmount * PLATFORM_CONFIG.COMMISSION_RATE);
  const netAmount = Math.max(totalAmount - commissionAmount, 0);
  const targetPaymentId = existingPayment?.id ? String(existingPayment.id) : randomUUID();

  if (existingPayment) {
    await sql.transaction([
      sql`
        UPDATE payments
        SET status = 'released',
            chapa_ref = COALESCE(chapa_ref, ${reqRow.submitted_tx_ref}),
            chapa_reference = COALESCE(chapa_reference, ${reqRow.submitted_tx_ref}),
            chapa_status = 'manual_verified',
            updated_at = NOW()
        WHERE id = ${targetPaymentId}
      `,
      sql`
        UPDATE jobs
        SET status = 'paid',
            updated_at = NOW()
        WHERE id = ${reqRow.job_id}
          AND status IN ('completed', 'payment_pending')
      `,
      sql`
        UPDATE payment_verification_requests
        SET status = 'approved',
            payment_id = ${targetPaymentId},
            reviewed_by_admin_id = ${admin.id},
            reviewed_at = NOW(),
            admin_note = ${note || "Verified and approved by Payment Administration."},
            updated_at = NOW()
        WHERE id = ${reqRow.id}
      `,
    ]);
  } else {
    await sql.transaction([
      sql`
        INSERT INTO payments (
          id, job_id, amount, commission_amount, net_amount,
          status, chapa_ref, chapa_reference, chapa_status,
          created_at, updated_at
        )
        VALUES (
          ${targetPaymentId},
          ${reqRow.job_id},
          ${totalAmount},
          ${commissionAmount},
          ${netAmount},
          'released',
          ${reqRow.submitted_tx_ref},
          ${reqRow.submitted_tx_ref},
          'manual_verified',
          NOW(),
          NOW()
        )
      `,
      sql`
        UPDATE jobs
        SET status = 'paid',
            updated_at = NOW()
        WHERE id = ${reqRow.job_id}
          AND status IN ('completed', 'payment_pending')
      `,
      sql`
        UPDATE payment_verification_requests
        SET status = 'approved',
            payment_id = ${targetPaymentId},
            reviewed_by_admin_id = ${admin.id},
            reviewed_at = NOW(),
            admin_note = ${note || "Verified and approved by Payment Administration."},
            updated_at = NOW()
        WHERE id = ${reqRow.id}
      `,
    ]);
  }

  await recordAuditEvent({
    actorType: "admin_employee",
    adminEmployeeId: admin.id,
    action: "admin_payment_verification_approved",
    module: "payments",
    targetType: "payment_verification",
    targetId: reqRow.id,
    reason: note || "Manual receipt & transaction ID verified",
    details: {
      jobId: reqRow.job_id,
      paymentId: targetPaymentId,
      submittedTxRef: reqRow.submitted_tx_ref,
      paymentChannel: reqRow.payment_channel,
      amount: totalAmount,
    },
  }).catch(() => undefined);

  await Promise.all([
    createNotification({
      userId: String(reqRow.client_id),
      type: "payment_confirmed",
      title: "Payment Verified & Confirmed",
      body: `Payment Admin verified your payment (${reqRow.submitted_tx_ref}) of ${totalAmount.toLocaleString()} ETB for "${reqRow.job_title}".`,
      linkHref: "/client/payments",
    }),
    createNotification({
      userId: String(reqRow.worker_id),
      type: "payment_confirmed",
      title: "Payment Verified & Confirmed",
      body: `Payment of ${totalAmount.toLocaleString()} ETB for "${reqRow.job_title}" (Ref: ${reqRow.submitted_tx_ref}) has been verified by Payment Admin.`,
      linkHref: "/worker/earnings",
    }),
    recordChatMilestone({
      clientId: String(reqRow.client_id),
      workerId: String(reqRow.worker_id),
      actorId: String(reqRow.client_id),
      eventType: "escrow_funded",
      title: "Payment Verified & Confirmed",
      description: `Payment Admin verified ${totalAmount.toLocaleString()} ETB via ${String(reqRow.payment_channel).toUpperCase()} (Ref: ${reqRow.submitted_tx_ref}).`,
      actionUrl: reqRow.contract_id ? `/contracts/${reqRow.contract_id}` : `/client/payments`,
      metadata: {
        jobId: reqRow.job_id,
        contractId: reqRow.contract_id,
        txRef: reqRow.submitted_tx_ref,
        amount: totalAmount,
        verifiedByAdmin: admin.employeeId || admin.id,
      },
    }),
  ]).catch(() => undefined);

  revalidatePath("/admin/payments");
  revalidatePath("/client/payments");
  revalidatePath(`/client/pay/${reqRow.job_id}`);
  revalidatePath("/worker/earnings");
  if (reqRow.contract_id) {
    revalidatePath(`/contracts/${reqRow.contract_id}`);
    revalidatePath(`/client/contracts/${reqRow.contract_id}`);
    revalidatePath(`/worker/contracts/${reqRow.contract_id}`);
  }

  return {
    success: true,
    status: "approved" as const,
    paymentId: targetPaymentId,
  };
}
