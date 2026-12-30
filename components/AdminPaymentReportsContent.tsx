"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UnifiedBarSplineChart } from "@/components/charts/UnifiedTrendChart";
import {
  Coins,
  TrendingUp,
  CreditCard,
  ShieldCheck,
  Search,
  X,
  UserRound,
  Wrench,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Eye,
  FileCheck2,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import {
  checkChapaPaymentLive,
  reviewPaymentVerification,
  type AdminPaymentReport,
  type AdminPaymentReportRow,
  type AdminPaymentVerificationRow,
} from "@/lib/actions/admin-payments";
import FadeContent from "@/components/ui/fade-content";
import { useLanguage } from "@/context/LanguageContext";
import { useFeedback } from "@/components/ui/feedback";
import { PaymentDetailDrawer } from "./admin/payments/PaymentDetailDrawer";
import { SidebarWaveBackdrop } from "./admin/SidebarWaveBackdrop";

function formatMoney(value: number) {
  return `ETB ${Math.round(value).toLocaleString()}`;
}

function statusClass(status: string) {
  if (status === "released") {
    return "bg-success/10 text-success border-success/20";
  }
  if (status === "refunded") {
    return "bg-destructive/10 text-destructive border-destructive/20";
  }
  return "bg-warning/10 text-warning border-warning/20";
}

const FILTER_TABS = ["all", "released", "held", "refunded"] as const;

export default function AdminPaymentReportsContent({
  report,
  canReviewPayments = false,
}: {
  report: AdminPaymentReport;
  canReviewPayments?: boolean;
}) {
  const { t, dateLocale } = useLanguage();
  const { toast } = useFeedback();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"ledger" | "verifications">(
    report.verifications.some((v) => v.status === "pending") ? "verifications" : "ledger",
  );
  const [search, setSearch] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<string>("all");
  const [verificationFilter, setVerificationFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [drawerPayment, setDrawerPayment] = useState<AdminPaymentReportRow | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [verifications, setVerifications] = useState<AdminPaymentVerificationRow[]>(report.verifications || []);
  const [reviewingVerif, setReviewingVerif] = useState<AdminPaymentVerificationRow | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [chapaLiveMsg, setChapaLiveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isCheckingChapa, setIsCheckingChapa] = useState(false);
  const [isPending, startTransition] = useTransition();

  const hasChartData = report.monthly.length > 0;
  const paymentsList = report.payments || [];
  const pendingVerificationsCount = verifications.filter((v) => v.status === "pending").length;

  const query = search.trim().toLowerCase();

  const filteredPayments = useMemo(() => {
    return paymentsList.filter((p) => {
      const matchesFilter = selectedFilter === "all" || p.status === selectedFilter;
      const haystack = [
        p.paymentId,
        p.jobTitle,
        p.clientName,
        p.workerName,
        p.chapaRef,
        p.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      const matchesSearch = !query || haystack.includes(query);
      return matchesFilter && matchesSearch;
    });
  }, [paymentsList, selectedFilter, query]);

  const filteredVerifications = useMemo(() => {
    return verifications.filter((v) => {
      const matchesStatus = verificationFilter === "all" || v.status === verificationFilter;
      const haystack = [
        v.id,
        v.jobTitle,
        v.clientName,
        v.clientEmail,
        v.workerName,
        v.submittedTxRef,
        v.paymentChannel,
        v.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      const matchesSearch = !query || haystack.includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [verifications, verificationFilter, query]);

  const handleOpenDrawer = (p: AdminPaymentReportRow) => {
    setDrawerPayment(p);
    setIsDrawerOpen(true);
  };

  const openVerificationReview = (v: AdminPaymentVerificationRow) => {
    setReviewingVerif(v);
    setAdminNote(v.adminNote || "");
    setChapaLiveMsg(null);
  };

  const handleLiveChapaCheck = async (v: AdminPaymentVerificationRow) => {
    setIsCheckingChapa(true);
    setChapaLiveMsg(null);
    try {
      const res = await checkChapaPaymentLive({
        txRef: v.submittedTxRef,
        jobId: v.jobId,
        verificationId: v.id,
      });
      if (res.success) {
        setChapaLiveMsg({
          ok: Boolean(res.confirmed),
          text: res.message || `Chapa status: ${res.chapaStatus || "checked"}`,
        });
        if (res.confirmed) {
          setVerifications((prev) =>
            prev.map((item) =>
              item.id === v.id
                ? { ...item, status: "approved", adminNote: "Confirmed directly via Chapa live verification check." }
                : item,
            ),
          );
          router.refresh();
        }
      } else {
        setChapaLiveMsg({ ok: false, text: res.error || "Unable to find record on Chapa." });
      }
    } finally {
      setIsCheckingChapa(false);
    }
  };

  const handleVerificationDecision = (decision: "approve" | "reject") => {
    if (!reviewingVerif) return;
    startTransition(async () => {
      const res = await reviewPaymentVerification({
        verificationId: reviewingVerif.id,
        decision,
        adminNote,
      });
      if (res.success && res.status) {
        const nextStatus: string = res.status;
        setVerifications((prev) =>
          prev.map((item) =>
            item.id === reviewingVerif.id
              ? {
                  ...item,
                  status: nextStatus,
                  adminNote: adminNote.trim() || (nextStatus === "approved" ? "Verified by Payment Administration." : null),
                  reviewedAt: new Date().toISOString(),
                }
              : item,
          ),
        );
        setReviewingVerif(null);
        toast.success(
          nextStatus === "approved"
            ? "Payment verified and confirmation sent to client and worker."
            : "Payment verification rejected and client notified.",
        );
        router.refresh();
      } else {
        toast.error(res.error || "Failed to review payment verification.");
      }
    });
  };

  const pendingVolume = Math.max(0, report.totals.grossVolume - report.totals.releasedVolume);

  return (
    <FadeContent blur duration={0.3} className="space-y-6 w-full">
      {/* 1. Flush, Unboxed Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {t("admin.payments.title")}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("admin.payments.desc")}
          </p>
        </div>
      </div>

      {/* 2. Top Summary KPI Cards (Reference layout) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Gross Escrow Volume */}
        <div className="relative overflow-hidden rounded-xl p-4 bg-card border border-accent/40 shadow-xs transition-all duration-200">
          <SidebarWaveBackdrop variant="admin" className="h-20 opacity-45 dark:opacity-25" />
          <div className="relative z-10">
            <div className="flex items-center justify-between text-muted-foreground mb-2">
              <span className="text-xs font-medium">{t("admin.payments.kpi.grossVolume")}</span>
              <div className="p-1.5 rounded-lg bg-accent/10 text-accent">
                <Coins className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-foreground font-mono">
              {formatMoney(report.totals.grossVolume)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">{t("adminExtra.payments.throughput")}</p>
          </div>
        </div>

        {/* Card 2: Artisan Payouts Released */}
        <div className="relative overflow-hidden rounded-xl p-4 bg-card border border-border shadow-xs">
          <SidebarWaveBackdrop variant="brand" className="h-20 opacity-40 dark:opacity-22" />
          <div className="relative z-10">
            <div className="flex items-center justify-between text-muted-foreground mb-2">
              <span className="text-xs font-medium">{t("admin.payments.kpi.released")}</span>
              <div className="p-1.5 rounded-lg bg-success/10 text-success">
                <ShieldCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-foreground font-mono">
              {formatMoney(report.totals.workerPayouts)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {report.totals.releasedCount} settled releases
            </p>
          </div>
        </div>

        {/* Card 3: Platform Commission (10%) */}
        <div className="relative overflow-hidden rounded-xl p-4 bg-card border border-border shadow-xs">
          <SidebarWaveBackdrop variant="admin" className="h-20 opacity-40 dark:opacity-22" />
          <div className="relative z-10">
            <div className="flex items-center justify-between text-muted-foreground mb-2">
              <span className="text-xs font-medium">{t("admin.payments.kpi.commission")}</span>
              <div className="p-1.5 rounded-lg bg-accent/10 text-accent">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-foreground font-mono">
              {formatMoney(report.totals.commissionRevenue)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">{t("adminExtra.pay.retained10")}</p>
          </div>
        </div>

        {/* Card 4: In Escrow Custody */}
        <div className="relative overflow-hidden rounded-xl p-4 bg-card border border-border shadow-xs">
          <SidebarWaveBackdrop variant="brand" className="h-20 opacity-40 dark:opacity-22" />
          <div className="relative z-10">
            <div className="flex items-center justify-between text-muted-foreground mb-2">
              <span className="text-xs font-medium">{t("admin.payments.kpi.inCustody")}</span>
              <div className="p-1.5 rounded-lg bg-warning/10 text-warning">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-foreground font-mono">
              {formatMoney(pendingVolume)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {report.totals.pendingCount} milestone holds
            </p>
          </div>
        </div>
      </div>

      {/* 3. Monthly Escrow Distribution Chart Card */}
      <UnifiedBarSplineChart
        title={t("admin.payments.chart.title")}
        subtitle={t("admin.payments.chart.desc")}
        data={hasChartData ? report.monthly : []}
        labelKey="month"
        barKey="grossVolume"
        barLabel={t("admin.payments.chart.gross")}
        barTheme="admin"
        lineKey="commissionRevenue"
        lineLabel={t("admin.payments.chart.commission")}
        lineColor="#45BA50"
        formatBarDetail={(v) => formatMoney(v)}
        formatLineDetail={(v) => formatMoney(v)}
        emptyText={t("admin.payments.chart.noData")}
      />

      {/* 3b. Pending Client Payment Receipt Verifications Banner */}
      {pendingVerificationsCount > 0 && (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
            <FileCheck2 className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold">
                {pendingVerificationsCount} Client Payment Verification{pendingVerificationsCount > 1 ? "s" : ""} Awaiting Review
              </p>
              <p className="text-[11px] opacity-85">
                Clients submitted a transaction ID and receipt screenshot after Chapa checkout failure or delay.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("verifications")}
            className="shrink-0 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition cursor-pointer"
          >
            Review Receipts ({pendingVerificationsCount})
          </button>
        </div>
      )}

      {/* 4. Floating Search & Section Switcher */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("verifications")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "verifications"
                ? "bg-accent text-accent-foreground shadow-xs"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Payment Verifications</span>
            {pendingVerificationsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-amber-500 text-black font-black">
                {pendingVerificationsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ledger")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeTab === "ledger"
                ? "bg-accent text-accent-foreground shadow-xs"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Transactions Ledger ({paymentsList.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("admin.payments.searchPlaceholder")}
              className="w-72 h-9 pl-9 pr-8 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/20 focus:border-accent transition-all duration-200"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {activeTab === "ledger" ? (
            <div className="flex items-center gap-2">
              {FILTER_TABS.map((filter) => {
                const isSelected = selectedFilter === filter;
                const filterLabel =
                  filter === "all"
                    ? t("admin.payments.filter.all")
                    : filter === "released"
                    ? t("admin.payments.filter.released")
                    : filter === "held"
                    ? t("admin.payments.filter.held")
                    : filter === "refunded"
                    ? t("admin.payments.filter.refunded")
                    : filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setSelectedFilter(filter)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? "bg-accent text-accent-foreground font-semibold"
                        : "bg-secondary text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {filterLabel}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {(["all", "pending", "approved", "rejected"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setVerificationFilter(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition cursor-pointer ${
                    verificationFilter === status
                      ? "bg-accent text-accent-foreground font-semibold"
                      : "bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 5. Separate Data Table Card */}
      {activeTab === "verifications" ? (
        <div className="bg-card border border-border rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-secondary/50 text-[11px] uppercase font-semibold text-muted-foreground tracking-wider">
                  <th className="py-3 px-4">Job & Transaction ID</th>
                  <th className="py-3 px-4">Client / Worker</th>
                  <th className="py-3 px-4">Channel & Receipt</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredVerifications.map((v) => (
                  <tr key={v.id} className="hover:bg-secondary/30 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-foreground line-clamp-1">{v.jobTitle}</p>
                      <p className="text-[11px] font-mono font-bold text-accent mt-0.5">{v.submittedTxRef}</p>
                      <p className="text-[10px] text-muted-foreground">{new Date(v.createdAt).toLocaleString(dateLocale)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-foreground">{v.clientName}</p>
                      <p className="text-[10px] text-muted-foreground">→ {v.workerName}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded bg-secondary border border-border font-mono text-[10px] font-bold uppercase">
                        {v.paymentChannel.replace("_", " ")}
                      </span>
                      <p className="text-[10px] text-muted-foreground truncate max-w-[160px] mt-1">
                        {v.receiptFileName}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-foreground">
                      {formatMoney(v.amount)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold border capitalize ${
                          v.status === "approved"
                            ? "bg-success/10 text-success border-success/20"
                            : v.status === "rejected"
                              ? "bg-destructive/10 text-destructive border-destructive/20"
                              : "bg-warning/10 text-warning border-warning/20"
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openVerificationReview(v)}
                        className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg bg-accent text-accent-foreground font-bold hover:opacity-90 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{v.status === "pending" ? "Inspect & Verify" : "View"}</span>
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredVerifications.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-muted-foreground text-xs">
                      No manual payment verification submissions match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <div className="bg-card border border-border rounded-xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500 shadow-xs">
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/50 text-[11px] uppercase font-semibold text-muted-foreground tracking-wider">
                <th className="py-3 px-4">{t("admin.payments.table.job")}</th>
                <th className="py-3 px-4">{t("admin.payments.table.client")} / {t("admin.payments.table.worker")}</th>
                <th className="py-3 px-4">{t("admin.payments.table.amount")}</th>
                <th className="py-3 px-4">{t("admin.payments.kpi.released")}</th>
                <th className="py-3 px-4">{t("admin.payments.kpi.commission")}</th>
                <th className="py-3 px-4">{t("admin.payments.table.status")}</th>
                <th className="py-3 px-4 text-right">{t("admin.payments.inspect")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredPayments.map((p) => (
                <tr
                  key={p.paymentId}
                  className="hover:bg-secondary/30 transition-colors group"
                >
                  {/* Job info */}
                  <td className="py-3 px-4">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-foreground line-clamp-1">{p.jobTitle}</p>
                      <p className="text-[10px] text-muted-foreground font-mono">
                        {p.chapaRef || `#${p.paymentId.slice(0, 8)}`}
                      </p>
                    </div>
                  </td>

                  {/* Parties */}
                  <td className="py-3 px-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <UserRound className="w-3 h-3 text-blue-500 shrink-0" />
                        <span className="font-medium text-foreground truncate max-w-[120px]">
                          {p.clientName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Wrench className="w-3 h-3 text-emerald-500 shrink-0" />
                        <span className="font-medium text-foreground truncate max-w-[120px]">
                          {p.workerName}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Gross Amount */}
                  <td className="py-3 px-4 font-mono font-bold text-foreground">
                    {formatMoney(p.amount)}
                  </td>

                  {/* Net Payout */}
                  <td className="py-3 px-4 font-mono font-bold text-success">
                    {formatMoney(p.netAmount)}
                  </td>

                  {/* Commission */}
                  <td className="py-3 px-4 font-mono font-semibold text-accent">
                    {formatMoney(p.commissionAmount)}
                  </td>

                  {/* Status */}
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold border ${statusClass(
                        p.status
                      )}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
                      <span className="capitalize">{p.status}</span>
                    </span>
                  </td>

                  {/* Action */}
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {p.status === "released" && (
                        <a
                          href={`/api/payments/${p.paymentId}/receipt`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold transition"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Receipt</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenDrawer(p)}
                        className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground font-semibold border border-border transition cursor-pointer"
                      >
                        <Eye className="w-3 h-3 text-muted-foreground" />
                        <span>{t("admin.payments.inspect")}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredPayments.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-0">
                    <div className="relative overflow-hidden py-16 text-center text-muted-foreground px-4">
                      <SidebarWaveBackdrop className="h-28 opacity-45 dark:opacity-25" />
                      <div className="relative z-10">
                        <CreditCard className="mx-auto h-8 w-8 opacity-40 mb-2" />
                        <p className="text-xs font-semibold text-foreground">
                          {t("admin.payments.noPayments")}
                        </p>
                        {search && (
                          <button
                            type="button"
                            onClick={() => setSearch("")}
                            className="mt-2 text-xs text-accent hover:underline cursor-pointer"
                          >
                            {t("adminExtra.common.clearSearchFilter")}
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Slide-out Payment Review Drawer */}
      <PaymentDetailDrawer
        payment={drawerPayment}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        canReviewPayments={canReviewPayments}
        onPaymentUpdated={() => router.refresh()}
      />

      {/* Payment Verification Review Modal */}
      {reviewingVerif && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-card border border-border rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Payment Receipt Verification
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {reviewingVerif.jobTitle} • {formatMoney(reviewingVerif.amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingVerif(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Close payment verification modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-secondary/40 rounded-xl p-3.5 border border-border">
              <div>
                <span className="text-[10px] uppercase font-bold text-muted-foreground block">Submitted Transaction ID</span>
                <span className="font-mono font-bold text-accent break-all">{reviewingVerif.submittedTxRef}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-muted-foreground block">Channel & Client</span>
                <span className="font-semibold text-foreground uppercase">{reviewingVerif.paymentChannel.replace("_", " ")}</span>
                <span className="text-muted-foreground"> • {reviewingVerif.clientName}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-muted-foreground block">Worker Payee</span>
                <span className="font-semibold text-foreground">{reviewingVerif.workerName}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-muted-foreground block">Chapa Local Record</span>
                <span className="font-mono text-foreground">
                  {reviewingVerif.existingChapaRef || "No Chapa ref"} ({reviewingVerif.existingPaymentStatus || "unpaid"})
                </span>
              </div>
              {reviewingVerif.clientNote && (
                <div className="sm:col-span-2 pt-1 border-t border-border/60">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground block">Client Note</span>
                  <p className="text-foreground">{reviewingVerif.clientNote}</p>
                </div>
              )}
            </div>

            {/* Uploaded Receipt Preview */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground">Uploaded Receipt ({reviewingVerif.receiptFileName})</span>
                <a
                  href={`/api/payments/verifications/${reviewingVerif.id}/receipt`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
                >
                  <span>Open Full Receipt</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <div className="rounded-xl border border-border bg-secondary/30 p-2 flex items-center justify-center max-h-72 overflow-hidden">
                {reviewingVerif.receiptMimeType.startsWith("image/") ? (
                  <img
                    src={`/api/payments/verifications/${reviewingVerif.id}/receipt`}
                    alt={reviewingVerif.receiptFileName}
                    className="max-h-68 w-auto rounded-lg object-contain"
                  />
                ) : (
                  <a
                    href={`/api/payments/verifications/${reviewingVerif.id}/receipt`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-8 px-4 text-xs font-bold text-accent hover:underline"
                  >
                    Open PDF Receipt Document
                  </a>
                )}
              </div>
            </div>

            {/* Live Chapa Check */}
            {canReviewPayments && (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isCheckingChapa}
                  onClick={() => void handleLiveChapaCheck(reviewingVerif)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-secondary hover:bg-secondary/80 text-xs font-bold text-foreground transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingChapa ? "animate-spin" : ""}`} />
                  <span>{isCheckingChapa ? "Querying Chapa..." : "Verify Transaction ID Live via Chapa"}</span>
                </button>
                {chapaLiveMsg && (
                  <div
                    className={`rounded-lg border p-3 text-xs font-medium ${
                      chapaLiveMsg.ok
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {chapaLiveMsg.text}
                  </div>
                )}
              </div>
            )}

            {/* Admin Note & Approve/Reject Actions */}
            {reviewingVerif.status === "pending" ? (
              canReviewPayments ? (
                <div className="space-y-3 pt-2 border-t border-border">
                  <div>
                    <label className="block text-xs font-bold text-foreground mb-1">
                      Verification Note / Rejection Reason
                    </label>
                    <textarea
                      rows={2}
                      value={adminNote}
                      onChange={(e) => setAdminNote(e.target.value)}
                      placeholder="Optional note when approving; required reason if rejecting."
                      className="w-full rounded-xl border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground outline-none focus:border-accent resize-none"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleVerificationDecision("reject")}
                      className="flex-1 py-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      Reject & Request New Receipt
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleVerificationDecision("approve")}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      {isPending ? "Verifying..." : "Approve & Send Verification"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-border bg-secondary/50 p-3 text-xs text-muted-foreground">
                  Read-only view: only Dispute & Payment Admins can approve or reject payment verifications.
                </div>
              )
            ) : (
              <div className="rounded-xl border border-border bg-secondary/50 p-3 text-xs text-foreground">
                <strong className="capitalize">{reviewingVerif.status}</strong>
                {reviewingVerif.adminNote ? ` — ${reviewingVerif.adminNote}` : ""}
              </div>
            )}
          </div>
        </div>
      )}
    </FadeContent>
  );
}
