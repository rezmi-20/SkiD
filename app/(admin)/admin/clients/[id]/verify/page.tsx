import { redirect, notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { updateClientVerificationStatus } from "@/lib/actions/admin";
import { setSuspendedStatus } from "@/lib/actions/super-admin";
import { maskFinLast4 } from "@/lib/fin-protection";
import { getClientIdentityColumns, toClientDisplayStatus } from "@/lib/client-verification";
import { authorizeAdminPermissionPage, hasAdminPermission } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { ensureCurrentVerificationAttempt, getVerificationHistory } from "@/lib/verification-operations";
import { evaluateClientApprovedConsistency } from "@/lib/client-verification-consistency";
import { getClientVerificationReminderSummary, sendClientVerificationReminder } from "@/lib/client-verification-reminders";
import { AdminClientVerifyClient } from "@/components/admin/clients/AdminClientVerifyClient";

export const dynamic = "force-dynamic";

export default async function ClientVerificationReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ error?: string; reminder?: string }>;
}) {
  const auth = await authorizeAdminPermissionPage("verification.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const admin = auth.admin;
  const queryParams = searchParams ? await searchParams : {};
  const errorMessage = queryParams.error ? decodeURIComponent(queryParams.error) : null;
  const reminderSent = queryParams.reminder === "sent";
  const capabilities = {
    canReview: hasAdminPermission(admin, "verification.review"),
    canSendReminder: admin.role === "content_verification_admin" && hasAdminPermission(admin, "verification.review"),
    canApprove: hasAdminPermission(admin, "verification.approve"),
    canReject: hasAdminPermission(admin, "verification.reject"),
    canRequestResubmission: hasAdminPermission(admin, "verification.request_resubmission"),
    canRevoke: hasAdminPermission(admin, "verification.revoke"),
    canSuspendAccount: hasAdminPermission(admin, "admin_accounts.suspend"),
    canReactivateAccount: hasAdminPermission(admin, "admin_accounts.reactivate"),
  };

  const { id } = await params;
  const columns = await getClientIdentityColumns();
  const selected = [
    "u.id AS user_id",
    "COALESCE(cp.full_name, u.email, 'Unknown client') AS full_name",
    "COALESCE(cp.is_verified, false) AS is_verified",
    "cp.user_id AS profile_user_id",
    ...(columns.has("avatar_url") ? ["cp.avatar_url"] : []),
    ...(columns.has("verification_status") ? ["cp.verification_status"] : []),
    ...(columns.has("verification_reason") ? ["cp.verification_reason"] : []),
    ...(columns.has("verified_at") ? ["cp.verified_at"] : []),
    ...(columns.has("fin_last4") ? ["cp.fin_last4"] : []),
    ...(columns.has("fayda_doc_url") ? ["cp.fayda_doc_url"] : []),
    "u.email",
    "u.phone",
    "u.is_suspended",
    "va.decided_by",
    "reviewer.work_email AS reviewer_email",
  ];
  const rows = await sql.query(
    `SELECT ${selected.join(", ")}
     FROM users u
     LEFT JOIN client_profiles cp ON cp.user_id = u.id
     LEFT JOIN verification_attempts va
       ON va.account_user_id = u.id
       AND va.account_type = 'client'
       AND va.is_current = true
     LEFT JOIN admin_employees reviewer ON reviewer.id = va.decided_by
     WHERE u.id = $1
       AND u.role = 'client'
     LIMIT 1`,
    [id],
  );
  const client = rows[0];

  if (!client) notFound();
  const rawDisplayStatus = client.verification_status
    ? toClientDisplayStatus(client.verification_status, client.is_verified)
    : client.is_verified
      ? "approved"
      : client.fin_last4 || client.fayda_doc_url
        ? "pending"
        : "not_started";
  const history = await getVerificationHistory("client", client.user_id);
  const approvedConsistency = evaluateClientApprovedConsistency({
    status: rawDisplayStatus,
    finLast4: client.fin_last4,
    documentRef: client.fayda_doc_url,
    verifiedAt: client.verified_at,
    reviewerId: client.decided_by,
    hasApprovedHistory: (history || []).some((event: any) => event.new_status === "approved"),
  });
  const invalidApproved = rawDisplayStatus === "approved" && !approvedConsistency.isValidApproved;
  const displayStatus = client.is_suspended ? "suspended" : invalidApproved ? "not_started" : rawDisplayStatus;
  const shouldEnsureAttempt = Boolean(
    client.profile_user_id &&
    !invalidApproved &&
    (displayStatus !== "not_started" || client.fin_last4 || client.fayda_doc_url),
  );
  const attempt = shouldEnsureAttempt ? await ensureCurrentVerificationAttempt("client", client.user_id) : null;
  const reminderSummary = await getClientVerificationReminderSummary(client.user_id);
  const reminderCoolingDown = reminderSummary.lastReminderAt
    ? Date.now() - new Date(reminderSummary.lastReminderAt).getTime() < 86_400_000
    : false;
  const profileReviewStatus = String(client.verification_status || displayStatus || "pending");
  const activeReviewStatus = String(attempt?.status || "pending") === "pending" || profileReviewStatus === "pending";
  const canRevealFin = Boolean(
    capabilities.canReview &&
    attempt?.id &&
    activeReviewStatus &&
    ["pending", "rejected", "resubmission_requested"].includes(String(client.verification_status || "pending")),
  );
  const canRevealDocument = Boolean(
    capabilities.canReview &&
    admin.role === "content_verification_admin" &&
    attempt?.id &&
    attempt.status === "pending" &&
    activeReviewStatus &&
    displayStatus === "pending" &&
    !client.is_suspended &&
    !client.is_verified,
  );

  async function approveClient() {
    "use server";
    const result = await updateClientVerificationStatus(id, "approved", undefined, attempt?.id ?? null);
    if (!result.success) {
      redirect(`/admin/clients/${id}/verify?error=${encodeURIComponent(result.error || "Failed to approve client.")}`);
    }
    redirect("/admin/verify");
  }

  async function updateClientStatus(formData: FormData) {
    "use server";
    const status = String(formData.get("status") || "").trim();
    const reason = String(formData.get("reason") || "").trim();
    const confirmedRevocation = formData.get("confirmRevocation") === "on";
    if (status === "revoked" && !confirmedRevocation) {
      redirect(`/admin/clients/${id}/verify?error=${encodeURIComponent("Confirm revocation before submitting.")}`);
    }
    const result = await updateClientVerificationStatus(id, status, reason, attempt?.id ?? null);
    if (!result.success) {
      redirect(`/admin/clients/${id}/verify?error=${encodeURIComponent(result.error || "Failed to update client status.")}`);
    }
    redirect("/admin/verify");
  }

  async function sendReminder() {
    "use server";
    const result = await sendClientVerificationReminder(id);
    if (!result.success) {
      redirect(`/admin/clients/${id}/verify?error=${encodeURIComponent(result.error || "Failed to send reminder.")}`);
    }
    redirect(`/admin/clients/${id}/verify?reminder=sent`);
  }

  async function setClientSuspension(formData: FormData) {
    "use server";
    const suspended = formData.get("suspended") === "true";
    const result = await setSuspendedStatus(id, suspended);
    if (!result.success) {
      redirect(`/admin/clients/${id}/verify?error=${encodeURIComponent(result.error || "Failed to update suspension status.")}`);
    }
    redirect(`/admin/clients/${id}/verify`);
  }

  return (
    <AdminClientVerifyClient
      id={id}
      client={client}
      displayStatus={displayStatus}
      attempt={attempt}
      history={history || []}
      invalidApproved={invalidApproved}
      approvedMissing={approvedConsistency.missing}
      maskedFin={maskFinLast4(client.fin_last4)}
      canRevealFin={canRevealFin}
      canRevealDocument={canRevealDocument}
      reminderLastAt={reminderSummary.lastReminderAt ? String(reminderSummary.lastReminderAt) : null}
      reminderCoolingDown={reminderCoolingDown}
      errorMessage={errorMessage}
      reminderSent={reminderSent}
      capabilities={capabilities}
      actions={{
        approveClient,
        updateClientStatus,
        sendReminder,
        setClientSuspension,
      }}
    />
  );
}
