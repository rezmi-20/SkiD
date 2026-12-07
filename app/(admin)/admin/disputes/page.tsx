export const dynamic = "force-dynamic";

import { getDisputes } from "@/lib/actions/disputes";
import AdminDisputesContent from "@/components/AdminDisputesContent";
import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";

export default async function DisputesPage() {
  const auth = await authorizeAdminPermissionPage("disputes.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }

  const disputes = await getDisputes();

  return (
    <div className="w-full space-y-6">
      <AdminDisputesContent initialDisputes={disputes as any} />
    </div>
  );
}
