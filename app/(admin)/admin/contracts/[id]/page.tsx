import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { getAdminPrincipal, hasAdminPermission } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { AdminContractDetailClient } from "@/components/admin/contracts/AdminContractDetailClient";

export const dynamic = "force-dynamic";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await getAdminPrincipal();
  if (!admin) {
    redirect("/admin/login");
  }

  const canRead =
    admin.role === "super_admin" ||
    hasAdminPermission(admin, "reports.read") ||
    hasAdminPermission(admin, "disputes.read") ||
    hasAdminPermission(admin, "payment_cases.read");

  if (!canRead) {
    return <AdminAccessDeniedView required="reports.read" />;
  }

  const { id } = await params;

  if (!UUID_REGEX.test(id)) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-4">
        <h1 className="text-lg font-bold text-foreground">Invalid Contract Identifier</h1>
        <p className="text-xs text-muted-foreground">The requested contract ID is not a valid record reference.</p>
        <Link
          href="/admin/contracts"
          className="inline-flex items-center px-4 py-2 rounded-lg bg-accent text-accent-foreground text-xs font-bold"
        >
          Return to Contracts Registry
        </Link>
      </div>
    );
  }

  const rows = await sql`
    SELECT
      c.id,
      c.job_id,
      c.status,
      c.terms_status,
      c.payment_amount,
      c.work_location,
      c.created_at,
      c.client_signed_at,
      c.worker_signed_at,
      c.signed_at,
      c.pdf_url,
      c.document_hash,
      COALESCE(j.title, 'Job #' || SUBSTRING(c.job_id::text, 1, 8)) AS job_title,
      j.status AS job_status,
      j.client_id,
      j.worker_id,
      COALESCE(cp.full_name, cu.email, 'Unknown Client') AS client_name,
      cu.email AS client_email,
      COALESCE(wp.full_name, wu.email, 'Unknown Worker') AS worker_name,
      wu.email AS worker_email
    FROM contracts c
    JOIN jobs j ON c.job_id = j.id
    JOIN users cu ON j.client_id = cu.id
    JOIN users wu ON j.worker_id = wu.id
    LEFT JOIN client_profiles cp ON cp.user_id = j.client_id
    LEFT JOIN worker_profiles wp ON wp.user_id = j.worker_id
    WHERE c.id = ${id}
    LIMIT 1
  `;

  if (rows.length === 0) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-4">
        <h1 className="text-lg font-bold text-foreground">Contract Not Found</h1>
        <p className="text-xs text-muted-foreground">No contract exists for reference {id}.</p>
        <div className="flex items-center justify-center gap-2">
          <Link
            href="/admin/contracts"
            className="inline-flex items-center px-4 py-2 rounded-lg bg-accent text-accent-foreground text-xs font-bold"
          >
            Contracts Registry
          </Link>
          <Link
            href="/admin/payments"
            className="inline-flex items-center px-4 py-2 rounded-lg border border-border bg-card text-foreground text-xs font-semibold"
          >
            Payments Ledger
          </Link>
        </div>
      </div>
    );
  }

  const row = rows[0];
  const [paymentRows, verificationRows] = await Promise.all([
    sql`
      SELECT
        id,
        amount,
        commission_amount,
        net_amount,
        status,
        chapa_status,
        chapa_ref,
        chapa_reference,
        created_at
      FROM payments
      WHERE job_id = ${row.job_id}
      ORDER BY CASE WHEN status = 'released' THEN 0 ELSE 1 END ASC, created_at DESC
      LIMIT 1
    `,
    sql`
      SELECT
        id,
        submitted_tx_ref,
        payment_channel,
        receipt_file_name,
        status,
        created_at
      FROM payment_verification_requests
      WHERE job_id = ${row.job_id}
      ORDER BY created_at DESC
      LIMIT 1
    `.catch(() => []),
  ]);

  const payRow = paymentRows[0];
  const verRow = verificationRows[0];

  return (
    <AdminContractDetailClient
      contract={{
        id: row.id,
        jobId: row.job_id,
        jobTitle: row.job_title,
        jobStatus: row.job_status ?? null,
        status: row.status ?? null,
        termsStatus: row.terms_status ?? null,
        amount: Number(row.payment_amount || 0),
        workLocation: row.work_location ?? null,
        createdAt: row.created_at ? String(row.created_at) : null,
        clientSignedAt: row.client_signed_at ? String(row.client_signed_at) : null,
        workerSignedAt: row.worker_signed_at ? String(row.worker_signed_at) : null,
        signedAt: row.signed_at ? String(row.signed_at) : null,
        pdfUrl: row.pdf_url ?? null,
        documentHash: row.document_hash ?? null,
        clientId: row.client_id,
        clientName: row.client_name,
        clientEmail: row.client_email ?? null,
        workerId: row.worker_id,
        workerName: row.worker_name,
        workerEmail: row.worker_email ?? null,
        payment: payRow
          ? {
              id: payRow.id,
              amount: Number(payRow.amount || 0),
              commissionAmount: Number(payRow.commission_amount || 0),
              netAmount: Number(payRow.net_amount || 0),
              status: payRow.status,
              chapaStatus: payRow.chapa_status ?? null,
              chapaRef: payRow.chapa_ref ?? null,
              chapaReference: payRow.chapa_reference ?? null,
              createdAt: payRow.created_at ? String(payRow.created_at) : "",
            }
          : null,
        verificationRequest: verRow
          ? {
              id: verRow.id,
              submittedTxRef: verRow.submitted_tx_ref,
              paymentChannel: verRow.payment_channel,
              receiptFileName: verRow.receipt_file_name,
              status: verRow.status,
              createdAt: verRow.created_at ? String(verRow.created_at) : "",
            }
          : null,
      }}
    />
  );
}
