import { getGovernanceReport, getMisuseIndicators } from "@/lib/actions/governance";
import { AdminGovernanceReportsClient } from "@/components/admin/governance/AdminGovernanceReportsClient";

export const dynamic = "force-dynamic";

export default async function GovernanceReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const period = params.period || "last_7_days";
  const [report, indicators] = await Promise.all([
    getGovernanceReport(period, params.from, params.to),
    getMisuseIndicators(),
  ]);
  if ("error" in report) throw new Error(report.error);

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
