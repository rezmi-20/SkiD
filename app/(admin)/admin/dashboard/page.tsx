import { sql } from "@/lib/db";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";
import { authorizeAdminPage, hasAdminPermission } from "@/lib/admin-authorization";
import { hasCompleteWorkerIdentity, toWorkerDisplayStatus } from "@/lib/worker-verification";
import type { MonthlyVolumePoint } from "@/components/admin/dashboard/EscrowVolumeChart";
import type { TradeStageItem } from "@/components/admin/dashboard/TradePipelineDistribution";
import type { RecentActivityItem } from "@/components/admin/dashboard/RecentEscrowActivity";
import type { PerformerItem } from "@/components/admin/dashboard/TopPerformers";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const admin = await authorizeAdminPage();
  const verificationCapabilities = {
    canRead: hasAdminPermission(admin, "verification.read"),
    canReview: hasAdminPermission(admin, "verification.review"),
    canApprove: hasAdminPermission(admin, "verification.approve"),
    canReject: hasAdminPermission(admin, "verification.reject"),
  };
  const dashboardCapabilities = {
    canReadDisputes: hasAdminPermission(admin, "disputes.read"),
    canReadContracts:
      admin.role === "super_admin" ||
      hasAdminPermission(admin, "reports.read") ||
      hasAdminPermission(admin, "disputes.read"),
    canReadPayments: hasAdminPermission(admin, "payment_cases.read"),
    canReadSupport: hasAdminPermission(admin, "support.read"),
    canReadReports: admin.role === "super_admin" && hasAdminPermission(admin, "reports.read"),
  };

  // ── 1. Live Aggregate Metrics from DB ────────────────────────────────
  const [paymentsSum, workersCount, contractsCount, disputesCount] = await Promise.all([
    sql`
      SELECT 
        COALESCE(SUM(amount), 0)::numeric AS total_volume,
        COALESCE(SUM(commission_amount), 0)::numeric AS total_commission,
        COUNT(*)::int AS transaction_count
      FROM payments
    `,
    sql`
      SELECT 
        COUNT(*)::int AS total_workers,
        COUNT(*) FILTER (WHERE is_verified = true)::int AS verified_workers,
        COUNT(*) FILTER (WHERE is_verified = false OR verification_status IS DISTINCT FROM 'approved')::int AS pending_workers
      FROM worker_profiles
    `,
    sql`
      SELECT 
        COUNT(*)::int AS total_contracts,
        COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active_contracts,
        COALESCE(SUM(payment_amount), 0)::numeric AS active_volume
      FROM contracts
    `,
    sql`
      SELECT 
        COUNT(*)::int AS total_disputes,
        COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved_disputes
      FROM disputes
    `,
  ]);

  const totalVolume = Number(paymentsSum[0]?.total_volume ?? 0);
  const totalCommission = Number(paymentsSum[0]?.total_commission ?? 0);
  const totalWorkers = Number(workersCount[0]?.total_workers ?? 0);
  const verifiedWorkers = Number(workersCount[0]?.verified_workers ?? 0);
  const pendingWorkersCount = Number(workersCount[0]?.pending_workers ?? 0);
  const activeContractsCount = Number(contractsCount[0]?.active_contracts ?? 0);
  const activeContractsVolume = Number(contractsCount[0]?.active_volume ?? 0);
  const totalDisputes = Number(disputesCount[0]?.total_disputes ?? 0);
  const resolvedDisputes = Number(disputesCount[0]?.resolved_disputes ?? 0);

  const revenueDisplay = `ETB ${totalVolume.toLocaleString()}`;
  const commissionDisplay = `ETB ${totalCommission.toLocaleString()}`;
  const contractsVolumeDisplay = `ETB ${activeContractsVolume.toLocaleString()}`;

  // ── 2. Real Monthly Trend (Rolling 12 Months) ─────────────────────────
  const monthlyVolumeRaw = await sql`
    SELECT 
      TO_CHAR(DATE_TRUNC('month', created_at), 'Mon') AS month,
      DATE_TRUNC('month', created_at) AS month_date,
      COALESCE(SUM(amount), 0)::int AS escrow_volume,
      COALESCE(SUM(commission_amount), 0)::int AS commission_earned,
      COUNT(*)::int AS tx_count
    FROM payments
    GROUP BY DATE_TRUNC('month', created_at), TO_CHAR(DATE_TRUNC('month', created_at), 'Mon')
    ORDER BY month_date ASC
  `;

  // Build continuous rolling 12-month window ending with current month
  const monthlyTrend: MonthlyVolumePoint[] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mStr = d.toLocaleDateString("en-US", { month: "short" });
    const match = monthlyVolumeRaw.find((r: any) => {
      if (!r.month_date) return false;
      const rd = new Date(r.month_date);
      return rd.getFullYear() === d.getFullYear() && rd.getMonth() === d.getMonth();
    });
    monthlyTrend.push({
      month: mStr,
      escrow: match ? Number(match.escrow_volume) : 0,
      commission: match ? Number(match.commission_earned) : 0,
      txCount: match ? Number(match.tx_count) : 0,
    });
  }

  // ── 3. Real Skilled Trades Distribution ──────────────────────────────
  const skillsRaw = await sql`
    SELECT 
      skill,
      COUNT(*)::int AS count
    FROM (
      SELECT unnest(skills) AS skill FROM worker_profiles
    ) s
    GROUP BY skill
    ORDER BY count DESC
    LIMIT 6
  `;

  const totalSkillAssignments = skillsRaw.reduce((sum: number, r: any) => sum + Number(r.count), 0);
  const colorPalette = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-accent", "bg-chart-4", "bg-chart-5"];

  const tradeStages: TradeStageItem[] = skillsRaw.map((r: any, idx: number) => {
    const count = Number(r.count);
    const value = totalSkillAssignments > 0 ? Math.round((count / totalSkillAssignments) * 100) : 0;
    return {
      name: String(r.skill || "Trade Skill"),
      count,
      value,
      color: colorPalette[idx % colorPalette.length],
    };
  });

  // ── 4. Real Recent System Activity (Payments, Jobs, Contracts, Disputes, Signups) ──
  const [recentPaymentsRaw, recentJobsRaw, recentDisputesRaw, recentSignupsRaw] = await Promise.all([
    sql`
      SELECT
        p.id,
        COALESCE(j.title, 'Milestone Payment') AS title,
        p.amount,
        p.status,
        p.created_at,
        COALESCE(wp.full_name, 'Artisan') AS actor_name
      FROM payments p
      LEFT JOIN jobs j ON j.id = p.job_id
      LEFT JOIN worker_profiles wp ON wp.user_id = j.worker_id
      ORDER BY p.created_at DESC
      LIMIT 4
    `,
    sql`
      SELECT
        j.id,
        j.title,
        j.budget,
        j.status,
        j.created_at,
        COALESCE(cp.full_name, cu.email, 'Client') AS actor_name
      FROM jobs j
      LEFT JOIN users cu ON cu.id = j.client_id
      LEFT JOIN client_profiles cp ON cp.user_id = j.client_id
      ORDER BY j.created_at DESC
      LIMIT 4
    `,
    sql`
      SELECT
        d.id,
        COALESCE(j.title, 'Dispute Case') AS title,
        d.status,
        d.created_at,
        COALESCE(cp.full_name, 'Participant') AS actor_name
      FROM disputes d
      LEFT JOIN jobs j ON j.id = d.job_id
      LEFT JOIN client_profiles cp ON cp.user_id = d.client_id
      ORDER BY d.created_at DESC
      LIMIT 3
    `,
    sql`
      SELECT
        u.id,
        u.role,
        u.email,
        u.created_at,
        COALESCE(wp.full_name, cp.full_name, u.email) AS actor_name
      FROM users u
      LEFT JOIN worker_profiles wp ON wp.user_id = u.id
      LEFT JOIN client_profiles cp ON cp.user_id = u.id
      WHERE u.email NOT LIKE 'archived-%@direskill.invalid'
      ORDER BY u.created_at DESC
      LIMIT 4
    `,
  ]);

  const combinedActivity = [
    ...recentPaymentsRaw.map((p: any) => ({
      id: `pay-${p.id}`,
      trade: String(p.title || "Milestone Payment"),
      value: `ETB ${Number(p.amount || 0).toLocaleString()}`,
      status: (p.status as any) || "released",
      ts: p.created_at ? new Date(p.created_at).getTime() : 0,
      date: p.created_at ? new Date(p.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Recent",
      artisan: String(p.actor_name || "Artisan"),
    })),
    ...recentJobsRaw.map((j: any) => ({
      id: `job-${j.id}`,
      trade: `Job: ${String(j.title || "Service Request")}`,
      value: j.budget ? `ETB ${Number(j.budget).toLocaleString()}` : "Negotiable",
      status: (j.status === "disputed" ? "disputed" : j.status === "completed" ? "released" : "active") as any,
      ts: j.created_at ? new Date(j.created_at).getTime() : 0,
      date: j.created_at ? new Date(j.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Recent",
      artisan: String(j.actor_name || "Client"),
    })),
    ...recentDisputesRaw.map((d: any) => ({
      id: `disp-${d.id}`,
      trade: `Dispute: ${String(d.title || "Case")}`,
      value: String(d.status || "open"),
      status: (d.status === "resolved" ? "released" : "disputed") as any,
      ts: d.created_at ? new Date(d.created_at).getTime() : 0,
      date: d.created_at ? new Date(d.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Recent",
      artisan: String(d.actor_name || "Participant"),
    })),
    ...recentSignupsRaw.map((u: any) => ({
      id: `usr-${u.id}`,
      trade: `New ${String(u.role || "user")} signup`,
      value: String(u.role || "user").toUpperCase(),
      status: "active" as any,
      ts: u.created_at ? new Date(u.created_at).getTime() : 0,
      date: u.created_at ? new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Recent",
      artisan: String(u.actor_name || u.email || "User"),
    })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 8);

  const recentActivities: RecentActivityItem[] = combinedActivity.map(({ ts: _ts, ...item }) => item);

  // ── 5. Real Top Performing Artisans ──────────────────────────────────
  const topArtisansRaw = await sql`
    SELECT 
      wp.id,
      wp.user_id,
      wp.full_name,
      wp.skills,
      wp.avatar_url,
      COALESCE(AVG(r.score), 5.0)::numeric(2,1) AS avg_rating,
      COUNT(DISTINCT r.id)::int AS rating_count,
      COUNT(DISTINCT j.id)::int AS completed_jobs,
      COALESCE(SUM(p.amount), 0)::int AS total_earnings
    FROM worker_profiles wp
    LEFT JOIN ratings r ON r.rated_id = wp.user_id AND COALESCE(r.is_hidden, false) = false
    LEFT JOIN jobs j ON j.worker_id = wp.user_id
    LEFT JOIN payments p ON p.job_id = j.id AND p.status = 'released'
    GROUP BY wp.id, wp.user_id, wp.full_name, wp.skills, wp.avatar_url
    ORDER BY avg_rating DESC, rating_count DESC, total_earnings DESC
    LIMIT 5
  `;

  const topPerformers: PerformerItem[] = topArtisansRaw.map((wp: any, idx: number) => {
    const skillsList = Array.isArray(wp.skills)
      ? wp.skills.join(", ")
      : typeof wp.skills === "string"
      ? wp.skills
      : "Skilled Artisan";
    return {
      id: String(wp.id || idx),
      name: String(wp.full_name || "Artisan"),
      specialty: skillsList,
      contracts: Number(wp.completed_jobs || 1),
      revenue: `ETB ${Number(wp.total_earnings || 0).toLocaleString()}`,
      rating: `${wp.avg_rating} ★ (${wp.rating_count})`,
      change: "100%",
      rank: idx + 1,
      avatar_url: wp.avatar_url,
    };
  });

  // ── 6. Real Pending Fayda Queue ──────────────────────────────────────
  const unverifiedWorkers = verificationCapabilities.canRead ? await sql`
    SELECT
      wp.user_id,
      wp.full_name,
      wp.skills,
      CASE
        WHEN wp.fayda_doc_url IS NOT NULL
         AND length(wp.fayda_doc_url) > 0
        THEN true
        ELSE false
      END AS has_document,
      wp.fin_last4,
      wp.avatar_url,
      wp.verification_status,
      wp.is_verified,
      wp.created_at,
      u.phone,
      u.email,
      u.is_suspended
    FROM worker_profiles wp
    JOIN users u ON wp.user_id = u.id
    WHERE wp.is_verified = false
       OR wp.verification_status IS DISTINCT FROM 'approved'
       OR wp.fayda_doc_url IS NULL
       OR length(wp.fayda_doc_url) = 0
       OR wp.fin_last4 IS NULL
       OR length(wp.fin_last4) <> 4
       OR u.is_suspended = true
    ORDER BY wp.created_at DESC
    LIMIT 10
  ` : [];

  const pendingWorkers = (unverifiedWorkers || []).map((worker: any) => {
    const identityComplete = hasCompleteWorkerIdentity({
      documentRef: worker.has_document ? "present" : "",
      finLast4: worker.fin_last4,
      finEncrypted: worker.fin_last4 ? "present" : "",
    });
    return {
      user_id: worker.user_id,
      full_name: worker.full_name || "Artisan",
      skills: worker.skills,
      has_document: Boolean(worker.has_document),
      avatar_url: worker.avatar_url,
      phone: worker.phone,
      email: worker.email,
      fin_last4: worker.fin_last4,
      created_at: worker.created_at ? String(worker.created_at) : undefined,
      verification_status: toWorkerDisplayStatus(
        worker.verification_status,
        worker.is_verified,
        worker.is_suspended,
        identityComplete,
      ),
      is_verified: Boolean(worker.is_verified && identityComplete),
      is_suspended: Boolean(worker.is_suspended),
    };
  });

  return (
    <AdminDashboardClient
      workerCount={totalWorkers}
      verifiedWorkerCount={verifiedWorkers}
      pendingVerifCount={pendingWorkersCount}
      activeContractCount={activeContractsCount}
      contractsVolumeDisplay={contractsVolumeDisplay}
      revenueDisplay={revenueDisplay}
      commissionDisplay={commissionDisplay}
      disputeCount={totalDisputes}
      resolvedDisputeCount={resolvedDisputes}
      monthlyTrend={monthlyTrend}
      tradeStages={tradeStages}
      recentActivities={recentActivities}
      topPerformers={topPerformers}
      unverifiedWorkers={pendingWorkers}
      verificationCapabilities={verificationCapabilities}
      dashboardCapabilities={dashboardCapabilities}
    />
  );
}
