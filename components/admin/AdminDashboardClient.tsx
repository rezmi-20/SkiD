"use client";

import { useState } from "react";
import { AdminMetricCard } from "./dashboard/AdminMetricCard";
import { EscrowVolumeChart, MonthlyVolumePoint } from "./dashboard/EscrowVolumeChart";
import { TradePipelineDistribution, TradeStageItem } from "./dashboard/TradePipelineDistribution";
import { RecentEscrowActivity, RecentActivityItem } from "./dashboard/RecentEscrowActivity";
import { TopPerformers, PerformerItem } from "./dashboard/TopPerformers";
import { PendingFaydaQueueTable } from "./dashboard/PendingFaydaQueueTable";
import { DollarSign, ShieldCheck, FileText, Clock } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import Link from "next/link";

interface Props {
  workerCount: number;
  verifiedWorkerCount: number;
  pendingVerifCount: number;
  activeContractCount: number;
  contractsVolumeDisplay: string;
  revenueDisplay: string;
  commissionDisplay: string;
  disputeCount: number;
  resolvedDisputeCount: number;
  monthlyTrend: MonthlyVolumePoint[];
  tradeStages: TradeStageItem[];
  recentActivities: RecentActivityItem[];
  topPerformers: PerformerItem[];
  unverifiedWorkers: any[];
  verificationCapabilities: {
    canRead: boolean;
    canReview: boolean;
    canApprove: boolean;
    canReject: boolean;
  };
  dashboardCapabilities?: {
    canReadDisputes: boolean;
    canReadContracts: boolean;
    canReadPayments: boolean;
    canReadSupport: boolean;
    canReadReports: boolean;
  };
}

export function AdminDashboardClient({
  workerCount,
  verifiedWorkerCount,
  pendingVerifCount,
  activeContractCount,
  contractsVolumeDisplay,
  revenueDisplay,
  commissionDisplay,
  disputeCount,
  resolvedDisputeCount,
  monthlyTrend,
  tradeStages,
  recentActivities,
  topPerformers,
  unverifiedWorkers,
  verificationCapabilities,
  dashboardCapabilities,
}: Props) {
  const { t } = useLanguage();
  const [selectedTrade, setSelectedTrade] = useState("All");
  const verifiedPercentage =
    workerCount > 0 ? Math.round((verifiedWorkerCount / workerCount) * 100) : 100;
  const volumeSparkline = monthlyTrend.map((m) => m.escrow);

  const openDisputes = Math.max(0, disputeCount - resolvedDisputeCount);
  const queues = [
    ...(verificationCapabilities.canRead
      ? [{ href: "/admin/verify", label: t("uiux.admin.queueVerify"), count: pendingVerifCount }]
      : []),
    ...(dashboardCapabilities?.canReadDisputes
      ? [{ href: "/admin/disputes", label: t("uiux.admin.queueDisputes"), count: openDisputes }]
      : []),
    ...(dashboardCapabilities?.canReadContracts
      ? [{ href: "/admin/contracts", label: t("uiux.admin.queueContracts"), count: activeContractCount }]
      : []),
    ...(dashboardCapabilities?.canReadSupport && !verificationCapabilities.canRead && !dashboardCapabilities?.canReadDisputes
      ? [{ href: "/admin/support", label: t("admin.sidebar.support" as any) || "Support Tickets", count: 0 }]
      : []),
  ];

  return (
    <div className="space-y-4 xl:space-y-5 2xl:space-y-6">
      <section
        aria-label={t("uiux.admin.queueTitle")}
        className="rounded-2xl xl:rounded-3xl border border-border-button-default bg-background-primary-default p-3.5 sm:p-4 xl:p-5"
      >
        <h2 className="text-xs xl:text-sm font-black uppercase tracking-wider text-text-primary">
          {t("uiux.admin.queueTitle")}
        </h2>
        <div className="mt-2.5 xl:mt-3 grid grid-cols-1 gap-2 xl:gap-2.5 sm:grid-cols-3">
          {queues.map((q) => (
            <Link
              key={q.href}
              href={q.href}
              className={`flex min-h-11 xl:min-h-13 items-center justify-between gap-3 rounded-xl xl:rounded-2xl border px-3.5 xl:px-4 py-2 xl:py-3 transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring ${
                q.count > 0
                  ? "border-amber-500/40 bg-amber-500/10"
                  : "border-border-button-default bg-background-secondary-default/60"
              }`}
            >
              <span className="text-xs font-bold text-text-primary">{q.label}</span>
              <span
                className={`rounded-full px-2.5 py-1 text-sm font-black ${
                  q.count > 0
                    ? "bg-amber-500 text-zinc-950"
                    : "bg-background-secondary-default text-text-tertiary"
                }`}
              >
                {q.count}
              </span>
            </Link>
          ))}
        </div>
      </section>
      {/* ── Row 1: Real Platform Metrics (100% Live DB Data) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <AdminMetricCard
          title={t("admin.dashboard.kpi.escrow")}
          value={revenueDisplay}
          change={`Comm: ${commissionDisplay}`}
          changeType="positive"
          icon={DollarSign}
          delay={0}
          highlight={true}
          href={dashboardCapabilities?.canReadReports ? "/admin/reports" : undefined}
          sparkline={volumeSparkline}
        />
        <AdminMetricCard
          title={t("admin.dashboard.kpi.artisans")}
          value={`${verifiedWorkerCount} / ${workerCount}`}
          change={`${verifiedPercentage}% ${t("admin.dashboard.kpi.allVerified")}`}
          changeType="positive"
          icon={ShieldCheck}
          delay={1}
          href={verificationCapabilities.canRead ? "/admin/workers" : undefined}
        />
        <AdminMetricCard
          title={t("admin.dashboard.kpi.contracts")}
          value={String(activeContractCount)}
          change={contractsVolumeDisplay}
          changeType="positive"
          icon={FileText}
          delay={2}
          href={dashboardCapabilities?.canReadContracts ? "/admin/contracts" : undefined}
        />
        <AdminMetricCard
          title={t("admin.dashboard.kpi.kyc")}
          value={String(pendingVerifCount)}
          change={pendingVerifCount === 0 ? t("admin.dashboard.kpi.allVerified") : `${pendingVerifCount} ${t("admin.dashboard.kpi.pendingCount")}`}
          changeType={pendingVerifCount === 0 ? "positive" : "neutral"}
          icon={Clock}
          delay={3}
          href={verificationCapabilities.canRead ? "/admin/verify" : undefined}
        />
      </div>

      {/* ── Row 2: Charts row (Real Escrow & Trade Distribution) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <EscrowVolumeChart data={monthlyTrend} />
        </div>
        <div className="lg:col-span-5 flex flex-col">
          <TradePipelineDistribution
            stages={tradeStages}
            totalActiveVolume={contractsVolumeDisplay}
            selectedTrade={selectedTrade}
            onSelectTrade={setSelectedTrade}
          />
        </div>
      </div>

      {/* ── Row 3: Bottom row (Real Recent Activity & Top Performers) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RecentEscrowActivity
          activities={recentActivities}
          canReadPayments={Boolean(dashboardCapabilities?.canReadPayments)}
        />
        <TopPerformers performers={topPerformers} />
      </div>

      {/* ── Row 4: Single Unified Data Surface for Pending Fayda Verifications (Only for Authorized Identity/Super Admins) ── */}
      {verificationCapabilities.canRead && (
        <div className="pt-2">
          <PendingFaydaQueueTable
            workers={unverifiedWorkers}
            canReview={verificationCapabilities.canReview}
            canApprove={verificationCapabilities.canApprove}
            canReject={verificationCapabilities.canReject}
            selectedTrade={selectedTrade}
            onTradeChange={setSelectedTrade}
          />
        </div>
      )}
    </div>
  );
}
