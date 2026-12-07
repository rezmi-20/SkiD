import { authorizeAdminPermissionPage, hasAdminPermission } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { getWorkerAvatarChangeRequests } from "@/lib/actions/worker-avatar";
import { WorkerAvatarRequestsClient } from "@/components/admin/WorkerAvatarRequestsClient";

export const dynamic = "force-dynamic";

export default async function WorkerAvatarRequestsPage() {
  const auth = await authorizeAdminPermissionPage("verification.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const admin = auth.admin;
  const requests = await getWorkerAvatarChangeRequests();
  return (
    <WorkerAvatarRequestsClient
      requests={requests as any[]}
      canReview={hasAdminPermission(admin, "verification.review")}
    />
  );
}
