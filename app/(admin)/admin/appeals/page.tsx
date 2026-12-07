import { getAppealsForReview, getEscalatedCasesForGovernance } from "@/lib/actions/governance";
import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { AdminAppealsClient } from "@/components/admin/appeals/AdminAppealsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Governance Appeals Queue | DireSkill Admin",
  description: "Super Admin escalation pipeline for contested dispute determinations and formal procedural appeals.",
};

export default async function AdminAppealsPage() {
  const auth = await authorizeAdminPermissionPage("appeals.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }

  const [appeals, escalations] = await Promise.all([
    getAppealsForReview(),
    getEscalatedCasesForGovernance(),
  ]);

  return (
    <AdminAppealsClient
      initialAppeals={appeals}
      escalatedDisputes={escalations.escalatedDisputes}
      escalatedSupportTickets={escalations.escalatedSupportTickets}
    />
  );
}
