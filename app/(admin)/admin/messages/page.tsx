import { redirect } from "next/navigation";
import { getAdminPrincipal } from "@/lib/admin-authorization";
import {
  getAdminChatDisplayName,
  getAdminChatTeamBadge,
  isChatEnabledAdminRole,
} from "@/lib/admin-chat";
import { AdminUserMessagesClient } from "@/components/admin/AdminUserMessagesClient";
import { ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminMessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ userId?: string }>;
}) {
  const admin = await getAdminPrincipal();
  if (!admin) redirect("/admin/login");

  if (!isChatEnabledAdminRole(admin.role)) {
    return (
      <div className="max-w-xl mx-auto mt-12 rounded-2xl border border-border bg-card p-6 text-center space-y-2 shadow-xs">
        <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
        <h1 className="text-base font-bold text-foreground">Direct User Chat Restricted</h1>
        <p className="text-xs text-muted-foreground">
          Super Admins oversee governance and platform audit logs only. Direct 1-on-1 user chat is reserved for operational admins (Verification, Disputes &amp; Payments, and Support Admins).
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  return (
    <AdminUserMessagesClient
      departmentLabel={getAdminChatDisplayName(admin.role)}
      teamBadge={getAdminChatTeamBadge(admin.role)}
      initialUserId={sp.userId}
    />
  );
}
