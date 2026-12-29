import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { recordAuditEvent } from "@/lib/audit-ledger";
import { isAuthenticatedCloudinaryUrl } from "@/lib/cloudinary-private";
import { isTrustedUploadReference } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const submitSchema = z.object({
  jobId: z.string().uuid("Invalid job identifier."),
  submittedTxRef: z
    .string()
    .trim()
    .min(4, "Enter a valid transaction ID (at least 4 characters).")
    .max(120, "Transaction ID is too long.")
    .regex(/^[A-Za-z0-9._:/-]+$/, "Transaction ID may contain letters, numbers, and - _ . : / only."),
  paymentChannel: z.enum(["chapa", "telebirr", "cbe_birr", "bank_transfer", "other"]).default("chapa"),
  receiptFileUrl: z.string().trim().min(1, "Please upload a receipt screenshot."),
  receiptFileName: z.string().trim().min(1).max(255),
  receiptMimeType: z.string().trim().min(1).max(120),
  clientNote: z.string().trim().max(500).optional(),
});

const ALLOWED_RECEIPT_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id || session.user.role !== "client") {
      return NextResponse.json({ error: "Only the paying client can submit payment verification." }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment verification details." },
        { status: 400 },
      );
    }

    const data = parsed.data;
    if (!ALLOWED_RECEIPT_MIMES.has(data.receiptMimeType.toLowerCase())) {
      return NextResponse.json(
        { error: "Receipt must be a PNG, JPEG, WEBP image or PDF document." },
        { status: 400 },
      );
    }

    if (!isTrustedUploadReference(data.receiptFileUrl) && !isAuthenticatedCloudinaryUrl(data.receiptFileUrl)) {
      return NextResponse.json(
        { error: "Uploaded receipt reference could not be verified." },
        { status: 400 },
      );
    }

    const jobRows = await sql`
      SELECT
        j.id AS job_id,
        j.title AS job_title,
        j.status AS job_status,
        j.client_id,
        j.worker_id,
        COALESCE(c.payment_amount, j.budget) AS expected_amount,
        p.id AS payment_id,
        p.status AS payment_status
      FROM jobs j
      LEFT JOIN contracts c ON c.job_id = j.id
      LEFT JOIN LATERAL (
        SELECT id, status
        FROM payments
        WHERE job_id = j.id
        ORDER BY created_at DESC
        LIMIT 1
      ) p ON true
      WHERE j.id = ${data.jobId}
        AND j.client_id = ${session.user.id}
      LIMIT 1
    `;

    const job = jobRows[0];
    if (!job) {
      return NextResponse.json({ error: "Job not found or unauthorized." }, { status: 404 });
    }
    if (!job.worker_id) {
      return NextResponse.json({ error: "No assigned worker found for this job." }, { status: 400 });
    }
    if (job.payment_status === "released" || job.job_status === "paid") {
      return NextResponse.json({ error: "Payment for this job is already verified and released." }, { status: 409 });
    }
    if (!["completed", "payment_pending", "disputed"].includes(String(job.job_status || "")) && !job.payment_id) {
      return NextResponse.json(
        { error: "Payment verification can only be submitted once work is completed or awaiting payment." },
        { status: 400 },
      );
    }

    const existingPending = await sql`
      SELECT id
      FROM payment_verification_requests
      WHERE job_id = ${data.jobId}
        AND status = 'pending'
      LIMIT 1
    `;
    if (existingPending.length > 0) {
      return NextResponse.json(
        { error: "A payment verification request for this job is already pending admin review." },
        { status: 409 },
      );
    }

    const verificationId = randomUUID();
    const serverAmount = Math.max(1, Math.round(Number(job.expected_amount || 0)));

    await sql`
      INSERT INTO payment_verification_requests (
        id,
        job_id,
        payment_id,
        client_id,
        worker_id,
        submitted_tx_ref,
        payment_channel,
        receipt_file_url,
        receipt_file_name,
        receipt_mime_type,
        client_note,
        amount,
        status,
        created_at,
        updated_at
      )
      VALUES (
        ${verificationId},
        ${job.job_id},
        ${job.payment_id ?? null},
        ${session.user.id},
        ${job.worker_id},
        ${data.submittedTxRef},
        ${data.paymentChannel},
        ${data.receiptFileUrl},
        ${data.receiptFileName.replace(/[\r\n\0]/g, "").slice(0, 255)},
        ${data.receiptMimeType.toLowerCase()},
        ${data.clientNote?.trim() || null},
        ${serverAmount},
        'pending',
        NOW(),
        NOW()
      )
    `;

    await recordAuditEvent({
      actorType: "user",
      userId: session.user.id,
      action: "payment_verification_submitted",
      module: "payments",
      targetType: "payment_verification",
      targetId: verificationId,
      details: {
        jobId: job.job_id,
        paymentId: job.payment_id ?? null,
        submittedTxRef: data.submittedTxRef,
        paymentChannel: data.paymentChannel,
        amount: serverAmount,
      },
    }).catch(() => undefined);

    return NextResponse.json({
      success: true,
      verification: {
        id: verificationId,
        submittedTxRef: data.submittedTxRef,
        paymentChannel: data.paymentChannel,
        receiptFileName: data.receiptFileName,
        status: "pending",
        adminNote: null,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("[PAYMENT_VERIFICATION_SUBMIT_ERROR]", error);
    return NextResponse.json({ error: "Unable to submit payment verification request." }, { status: 500 });
  }
}
