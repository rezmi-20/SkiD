import { sql } from "@/lib/db";
import { ContractsOversightClient } from "@/components/admin/ContractsOversightClient";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { getAdminPrincipal, hasAdminPermission } from "@/lib/admin-authorization";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ContractsPage() {
  const admin = await getAdminPrincipal();
  if (!admin) {
    redirect("/admin/login");
  }
  const canRead =
    admin.role === "super_admin" ||
    hasAdminPermission(admin, "reports.read") ||
    hasAdminPermission(admin, "disputes.read");
  if (!canRead) {
    return <AdminAccessDeniedView required="reports.read" />;
  }

  // Fetch all contracts along with client & worker names and job titles
  const contractsData = await sql`
    SELECT
      c.id,
      c.job_id AS "jobId",
      c.status,
      c.terms_status AS "termsStatus",
      c.payment_amount AS "paymentAmount",
      c.work_location AS "workLocation",
      c.created_at AS "createdAt",
      c.pdf_url AS "pdfUrl",
      c.document_hash AS "documentHash",
      c.client_signed_at AS "clientSignedAt",
      c.worker_signed_at AS "workerSignedAt",
      c.signed_at AS "signedAt",
      j.title AS "jobTitle",
      cp.full_name AS "clientName",
      wp.full_name AS "workerName"
    FROM contracts c
    JOIN jobs j ON c.job_id = j.id
    JOIN client_profiles cp ON j.client_id = cp.user_id
    JOIN worker_profiles wp ON j.worker_id = wp.user_id
    ORDER BY c.created_at DESC
  `;

  // Format datetimes to string
  const formattedContracts = (contractsData || []).map((c: any) => ({
    id: c.id,
    jobId: c.jobId,
    jobTitle: c.jobTitle,
    clientName: c.clientName,
    workerName: c.workerName,
    status: c.status,
    termsStatus: c.termsStatus,
    amount: Number(c.paymentAmount || 0),
    workLocation: c.workLocation,
    createdAt: c.createdAt ? String(c.createdAt) : null,
    clientSignedAt: c.clientSignedAt ? String(c.clientSignedAt) : null,
    workerSignedAt: c.workerSignedAt ? String(c.workerSignedAt) : null,
    signedAt: c.signedAt ? String(c.signedAt) : null,
    pdfUrl: c.pdfUrl,
    documentHash: c.documentHash || null,
  }));

  return <ContractsOversightClient initialContracts={formattedContracts} />;
}
