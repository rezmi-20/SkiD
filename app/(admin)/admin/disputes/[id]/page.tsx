import { notFound } from "next/navigation";
import AdminDisputeCaseTabs from "@/components/admin/AdminDisputeCaseTabs";
import { AdminDisputeCaseHeader } from "@/components/admin/disputes/AdminDisputeCaseHeader";
import { getAdminDisputeDetails } from "@/lib/actions/disputes";
import { getDisputeFinancialCase } from "@/lib/actions/dispute-financial-actions";
import { authorizeAdminPermissionPage, hasAdminPermission } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import AiAssistPanel from "@/components/ai/AiAssistPanel";

export const dynamic = "force-dynamic";

export default async function AdminDisputeCasePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await authorizeAdminPermissionPage("disputes.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const admin = auth.admin;
  const { id } = await params;
  const query = searchParams ? await searchParams : {};
  const actionError = typeof query.disputeActionError === "string" ? query.disputeActionError : null;
  const data = await getAdminDisputeDetails(id);
  if (!data) notFound();

  const financialCase = await getDisputeFinancialCase(id);
  const { dispute, events, evidence, responses, notes } = data;
  const conflictAdminIds = Array.isArray(dispute.conflict_admin_ids) ? dispute.conflict_admin_ids.map(String) : [];
  const isConflicted = conflictAdminIds.includes(admin.id);
  const isDisputePaymentAdmin = admin.role === "dispute_payment_admin";
  const isAssignedToCurrentAdmin = dispute.assigned_admin_id === admin.id;
  const isTerminal = ["resolved", "dismissed"].includes(String(dispute.status || ""));
  const canClaim =
    hasAdminPermission(admin, "disputes.review") &&
    isDisputePaymentAdmin &&
    !isConflicted &&
    !isTerminal &&
    !isAssignedToCurrentAdmin;
  const canDeclareConflict =
    hasAdminPermission(admin, "disputes.review") &&
    isDisputePaymentAdmin &&
    !isConflicted &&
    isAssignedToCurrentAdmin &&
    !isTerminal;
  const canOperate =
    hasAdminPermission(admin, "disputes.review") &&
    isDisputePaymentAdmin &&
    !isConflicted &&
    isAssignedToCurrentAdmin &&
    !isTerminal;
  const canRequest = canOperate && hasAdminPermission(admin, "disputes.request_evidence");
  const canResolve = canOperate && hasAdminPermission(admin, "disputes.resolve");

  return (
    <div className="w-full space-y-6 pb-24">
      {/* 1. Flush, Unboxed Header with 100% Trilingual Localization */}
      <AdminDisputeCaseHeader
        dispute={dispute}
        isDisputePaymentAdmin={isDisputePaymentAdmin}
        isTerminal={isTerminal}
        actionError={actionError}
      />

      {canOperate && (
        <AiAssistPanel
          mode="admin"
          surface="admin"
          initialText={[
            `Status: ${dispute.status ?? "unknown"}`,
            dispute.reason ? `Reason: ${dispute.reason}` : "",
            dispute.description ? `Description: ${dispute.description}` : "",
            `Evidence items: ${evidence?.length ?? 0}`,
            `Responses: ${responses?.length ?? 0}`,
          ]
            .filter(Boolean)
            .join(". ")
            .slice(0, 2000)}
        />
      )}

      {/* 2. Unified Case Tabs Component */}
      <AdminDisputeCaseTabs
        dispute={dispute}
        financialCase={financialCase}
        events={events}
        evidence={evidence}
        responses={responses}
        notes={notes}
        disputeId={id}
        actionError={actionError}
        isConflicted={isConflicted}
        isAssignedToCurrentAdmin={isAssignedToCurrentAdmin}
        hasAssignedAdmin={Boolean(dispute.assigned_admin_id)}
        isTerminal={isTerminal}
        canClaim={canClaim}
        canDeclareConflict={canDeclareConflict}
        canOperate={canOperate}
        canRequest={canRequest}
        canResolve={canResolve}
      />
    </div>
  );
}
