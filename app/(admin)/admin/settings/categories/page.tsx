import { authorizeAdminRolePage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { getServiceCategoriesAdmin } from "@/lib/actions/master-data";
import { CategoriesManagerClient } from "@/components/admin/settings/CategoriesManagerClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Service Categories | DireSkill Admin",
  description: "Manage DireSkill skilled trade categories.",
};

export default async function AdminCategoriesSettingsPage() {
  const auth = await authorizeAdminRolePage("super_admin");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const categories = await getServiceCategoriesAdmin();
  return <CategoriesManagerClient initialCategories={categories} />;
}
