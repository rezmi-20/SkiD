import { getGovernanceReport, getMisuseIndicators } from "@/lib/actions/governance";
import { authorizeAdminPermissionPage, hasAdminPermission } from "@/lib/admin-authorization";
import { AdminAccessDeniedView } from "@/components/admin/AdminAccessDeniedView";
import { AdminGovernanceReportsClient } from "@/components/admin/governance/AdminGovernanceReportsClient";

export const dynamic = "force-dynamic";

export default async function GovernanceReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string }>;
}) {
  const auth = await authorizeAdminPermissionPage("reports.read");
  if (!auth.authorized) {
    return <AdminAccessDeniedView required={auth.required} />;
  }

  const params = await searchParams;
  const period = params.period || "last_7_days";
  const canReadMisuse = hasAdminPermission(auth.admin, "admin_misconduct.review");
  const [report, indicators] = await Promise.all([
    getGovernanceReport(period, params.from, params.to),
    canReadMisuse ? getMisuseIndicators().catch(() => []) : Promise.resolve([]),
  ]);
  if ("error" in report) return <AdminAccessDeniedView required={report.error} />;

  return (
    <AdminGovernanceReportsClient
      report={report}
      indicators={indicators}
      period={period}
      from={params.from || ""}
      to={params.to || ""}
    />
  );
}
