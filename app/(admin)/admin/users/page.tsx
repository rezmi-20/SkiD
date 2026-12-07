import { getAllUsers } from "@/lib/actions/super-admin";
import { SuperAdminUsersClient } from "@/components/admin/SuperAdminUsersClient";
import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "User Management | DireSkill Super Admin",
  description: "Manage all platform accounts — clients, workers, and admins.",
};

export default async function UsersPage() {
  const auth = await authorizeAdminPermissionPage("admin_accounts.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const users = await getAllUsers();

  return <SuperAdminUsersClient initialUsers={users} />;
}
