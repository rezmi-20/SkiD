import { authorizeAdminRolePage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { CourtEvidenceClient } from "@/components/admin/CourtEvidenceClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Court Evidence Disclosure | DireSkill Super Admin",
  description: "Official legal evidence export and certification for Ethiopian judicial authorities.",
};

export default async function CourtEvidencePage() {
  const auth = await authorizeAdminRolePage("super_admin");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const { admin } = auth;

  return (
    <CourtEvidenceClient
      adminEmployeeId={admin.employeeId || admin.id}
      adminFullName={admin.fullName || admin.email || "Super Administrator"}
    />
  );
}
