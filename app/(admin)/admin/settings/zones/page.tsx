import { authorizeAdminRolePage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { getZonesAdmin } from "@/lib/actions/master-data";
import { ZonesManagerClient } from "@/components/admin/settings/ZonesManagerClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Dire Dawa Zones | DireSkill Admin",
  description: "Manage Dire Dawa neighborhood zones for geolocation and worker discovery.",
};

export default async function AdminZonesSettingsPage() {
  const auth = await authorizeAdminRolePage("super_admin");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }
  const zones = await getZonesAdmin();
  return <ZonesManagerClient initialZones={zones} />;
}
