import { authorizeAdminPermissionPage } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { getAdminSupportTickets } from "@/lib/actions/support";
import { AdminSupportQueueClient } from "@/components/admin/support/AdminSupportQueueClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Support Desk Queue | DireSkill Admin",
  description: "Handle user tickets, provide contract dispute guidance, and coordinate department resolutions.",
};

export default async function AdminSupportQueuePage() {
  const auth = await authorizeAdminPermissionPage("support.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }

  // Fetch tickets for initial state
  const tickets = await getAdminSupportTickets("all", "");

  return <AdminSupportQueueClient initialTickets={tickets} />;
}
