import { notFound, redirect } from "next/navigation";
import {
  addSupportInternalNote,
  changeSupportPriority,
  claimSupportTicket,
  closeSupportTicket,
  escalateSupportSafety,
  escalateSupportToDispute,
  escalateSupportToVerification,
  getAdminSupportTicketDetails,
  resolveSupportTicket,
} from "@/lib/actions/support";
import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { isChatEnabledAdminRole } from "@/lib/admin-chat";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { AdminSupportDetailClient } from "@/components/admin/support/AdminSupportDetailClient";

export const dynamic = "force-dynamic";

export default async function AdminSupportDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const auth = await authorizeAdminPermissionPage("support.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }

  const { id } = await params;
  const { error: queryError } = await searchParams;
  const data = await getAdminSupportTicketDetails(id);
  if (!data) notFound();
  const { ticket, messages, events, notes, attachments, canOperate, canReadOnly } = data;

  const isAssigned = Boolean(ticket.assigned_admin_id);
  const isTerminal = ["resolved", "closed"].includes(ticket.status);

  async function claim(formData: FormData) {
    "use server";
    const result = await claimSupportTicket(id, Number(formData.get("assignmentVersion") || 0), String(formData.get("reason") || ""));
    if (!result.success) {
      redirect(`/admin/support/${id}?error=${encodeURIComponent(result.error || "Claim failed")}`);
    }
    redirect(`/admin/support/${id}`);
  }

  async function priority(formData: FormData) {
    "use server";
    const result = await changeSupportPriority(id, String(formData.get("priority") || "normal") as any, String(formData.get("reason") || ""));
    if (!result.success) {
      redirect(`/admin/support/${id}?error=${encodeURIComponent(result.error || "Priority change failed")}`);
    }
    redirect(`/admin/support/${id}`);
  }

  async function note(formData: FormData) {
    "use server";
    const result = await addSupportInternalNote(id, String(formData.get("note") || ""));
    if (!result.success) {
      redirect(`/admin/support/${id}?error=${encodeURIComponent(result.error || "Note failed")}`);
    }
    redirect(`/admin/support/${id}`);
  }

  async function escalateVerification(formData: FormData) {
    "use server";
    const result = await escalateSupportToVerification(id, String(formData.get("reason") || ""));
    if (!result.success) {
      redirect(`/admin/support/${id}?error=${encodeURIComponent(result.error || "Escalation failed")}`);
    }
    redirect(`/admin/support/${id}`);
  }

  async function escalateDispute(formData: FormData) {
    "use server";
    const result = await escalateSupportToDispute(id, String(formData.get("reason") || ""));
    if (!result.success) {
      redirect(`/admin/support/${id}?error=${encodeURIComponent(result.error || "Escalation failed")}`);
    }
    redirect(`/admin/support/${id}`);
  }

  async function escalateSafety(formData: FormData) {
    "use server";
    const result = await escalateSupportSafety(id, String(formData.get("reason") || ""));
    if (!result.success) {
      redirect(`/admin/support/${id}?error=${encodeURIComponent(result.error || "Escalation failed")}`);
    }
    redirect(`/admin/support/${id}`);
  }

  async function resolve(formData: FormData) {
    "use server";
    const result = await resolveSupportTicket(id, String(formData.get("resolutionType") || "") as any, String(formData.get("summary") || ""));
    if (!result.success) {
      redirect(`/admin/support/${id}?error=${encodeURIComponent(result.error || "Resolution failed")}`);
    }
    redirect(`/admin/support/${id}`);
  }

  async function close() {
    "use server";
    const result = await closeSupportTicket(id);
    if (!result.success) {
      redirect(`/admin/support/${id}?error=${encodeURIComponent(result.error || "Close failed")}`);
    }
    redirect(`/admin/support/${id}`);
  }

  return (
    <AdminSupportDetailClient
      ticket={ticket}
      messages={messages}
      events={events}
      notes={notes}
      attachments={attachments}
      canOperate={canOperate}
      canReadOnly={canReadOnly}
      canDirectMessage={isChatEnabledAdminRole(auth.admin.role)}
      isAssigned={isAssigned}
      isTerminal={isTerminal}
      queryError={queryError}
      actions={{
        claim,
        priority,
        note,
        escalateVerification,
        escalateDispute,
        escalateSafety,
        resolve,
        close,
      }}
    />
  );
}
