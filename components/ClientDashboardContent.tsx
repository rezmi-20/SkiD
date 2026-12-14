"use client";

import { useLanguage } from "@/context/LanguageContext";
import Link from "next/link";
import { useState, useMemo } from "react";
import CountUp from "@/components/ui/count-up";
import { cx } from "@/utils/cx";
import { Chip } from "@/components/base/badges/chip";
import EmptyStateIllustration from "@/components/illustrations/EmptyStateIllustration";
import ActiveDisputeAlertBanner, { type DashboardActiveDispute } from "@/components/disputes/ActiveDisputeAlertBanner";
import {
  RiFlashlightFill,
  RiDropFill,
  RiPaintBrushFill,
  RiHomeGearFill,
  RiBroadcastFill,
  RiFireFill,
  RiHammerFill,
  RiToolsFill,
  RiEyeLine,
  RiEyeOffLine,
  RiAddLine,
  RiArrowLeftRightLine,
  RiArrowRightSLine,
  RiShieldCheckFill,
  RiFileTextLine,
  RiBriefcaseFill,
  RiBankCardLine,
  RiCheckDoubleLine,
  RiFilePaperLine,
  RiCustomerService2Line,
  RiCompass3Line,
} from "@remixicon/react";

/* ── Charles UX Named Animation Tokens ───────────────────────────────── */
const SPRINGS = {
  sheet: { type: "spring", damping: 28, stiffness: 320, mass: 0.8 } as const,
  stagger: 0.04,
  fastTap: { duration: 0.1, ease: [0.32, 0.72, 0, 1] } as const,
};

/* ── Types ─────────────────────────────────────────────────────────── */
interface ClientDashboardContentProps {
  userData: {
    fullName: string;
    firstName: string;
    avatarUrl: string | null;
    greeting: string;
    totalSpent?: number;
    completedProjects?: number;
    identityVerified?: boolean;
    verificationStatus?: string;
  };
  activeContracts: any[];
  recentJobs: any[];
  payments?: any[];
  activeDisputes?: DashboardActiveDispute[];
}

/* ── Top Trades Grid Data (5 Active + 3 Coming Soon in 2x4 Layout) ─── */
const TOP_TRADES = [
  {
    nameKey: "search.trade.electrical",
    category: "electrical",
    icon: RiFlashlightFill,
    iconColor: "text-amber-500",
    iconBg: "bg-amber-500/10",
    countText: "+24",
    isComingSoon: false,
  },
  {
    nameKey: "search.trade.plumbing",
    category: "plumbing",
    icon: RiDropFill,
    iconColor: "text-blue-500",
    iconBg: "bg-blue-500/10",
    countText: "+18",
    isComingSoon: false,
  },
  {
    nameKey: "search.trade.painting",
    category: "painting",
    icon: RiPaintBrushFill,
    iconColor: "text-pink-500",
    iconBg: "bg-pink-500/10",
    countText: "+14",
    isComingSoon: false,
  },
  {
    nameKey: "search.trade.finishing",
    category: "house_finishing",
    icon: RiHomeGearFill,
    iconColor: "text-emerald-500",
    iconBg: "bg-emerald-500/10",
    countText: "+19",
    isComingSoon: false,
  },
  {
    nameKey: "search.trade.satellite",
    category: "satellite_dish",
    icon: RiBroadcastFill,
    iconColor: "text-cyan-500",
    iconBg: "bg-cyan-500/10",
    countText: "+12",
    isComingSoon: false,
  },
  {
    nameKey: "clientDash.trade.welder",
    category: "welding",
    icon: RiFireFill,
    iconColor: "text-red-500",
    iconBg: "bg-red-500/10",
    countText: "",
    isComingSoon: true,
  },
  {
    nameKey: "clientDash.trade.carpentry",
    category: "carpentry",
    icon: RiHammerFill,
    iconColor: "text-amber-600",
    iconBg: "bg-amber-600/10",
    countText: "",
    isComingSoon: true,
  },
  {
    nameKey: "clientDash.trade.masonry",
    category: "masonry",
    icon: RiToolsFill,
    iconColor: "text-orange-500",
    iconBg: "bg-orange-500/10",
    countText: "",
    isComingSoon: true,
  },
];

/* Helper to map a contract to an authentic trade background photo */
function getContractBgImage(title?: string, skills?: string[]) {
  const text = `${title || ""} ${(skills || []).join(" ")}`.toLowerCase();
  if (
    text.includes("electr") ||
    text.includes("wir") ||
    text.includes("light") ||
    text.includes("dish") ||
    text.includes("satellite")
  ) {
    return "/images/artisan-register-hero.jpg";
  }
  if (text.includes("plumb") || text.includes("pipe") || text.includes("water") || text.includes("leak")) {
    return "/images/worker_workbench_hero.jpg";
  }
  return "/images/client_project_hero.jpg";
}

/* ── Subcomponent: Contract Card with Sixpay Sparkline Curve (Direct Routing) ── */
function ContractCard({
  contract,
  index,
  isDesktop = false,
}: {
  contract: any;
  index: number;
  isDesktop?: boolean;
}) {
  const isElectric = index % 2 === 0;
  const curveColor = contract.curveColor || (isElectric ? "#45BA50" : "#3B82F6");
  const proName = contract.worker_name || contract.proName || "Artisan Pro";
  const jobTitle = contract.job_title || contract.trade || "Contract Agreement";
  const budgetVal = contract.budgetVal || (contract.budget ? Number(contract.budget).toLocaleString() : "1,000");
  const bgImage = getContractBgImage(jobTitle, contract.worker_skills);
  const contractId = contract.contract_id || contract.id || "1";

  return (
    <Link
      href={`/contracts/${contractId}`}
      className={cx(
        "rounded-3xl p-5 bg-background-secondary-default border border-border-button-default shadow-xs",
        "flex flex-col justify-between h-[185px] cursor-pointer relative overflow-hidden select-none group transition-all",
        "hover:border-[#45BA50]/50 hover:shadow-md active:scale-[0.98]",
        isDesktop ? "w-full" : "snap-start shrink-0 w-[240px] sm:w-[260px]"
      )}
    >
      {/* Subtle authentic trade background photo overlay */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-8 group-hover:opacity-15 transition-opacity pointer-events-none"
        style={{ backgroundImage: `url('${bgImage}')` }}
      />

      {/* Card Top: Worker Name + Round Trade Icon Badge */}
      <div className="flex items-start justify-between relative z-10">
        <div className="min-w-0 pr-2">
          <h3 className="text-body-medium font-bold text-text-primary leading-tight truncate group-hover:text-[#45BA50] transition-colors">
            {proName}
          </h3>
          <p className="text-caption-1-semibold text-text-tertiary truncate mt-0.5">
            {jobTitle}
          </p>
        </div>

        {/* Circular Brand Icon on Top Right */}
        <div
          className={cx(
            "w-9 h-9 rounded-full flex items-center justify-center shrink-0 shadow-xs",
            isElectric ? "bg-[#18261b] text-[#45BA50]" : "bg-blue-950 text-blue-400"
          )}
        >
          {isElectric ? (
            <RiFlashlightFill className="w-4 h-4" />
          ) : (
            <RiDropFill className="w-4 h-4" />
          )}
        </div>
      </div>

      {/* Card Middle: Value + Status Tag (ZERO ESCROW) */}
      <div className="relative z-10 mt-1">
        <p className="text-title-2-medium font-black text-text-primary dark:text-white tracking-tight flex items-baseline">
          <span className="text-xs font-bold text-zinc-700 dark:text-zinc-200 mr-1.5">ETB</span>
          {budgetVal}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span
            className={cx(
              "text-[11px] font-bold flex items-center gap-0.5",
              isElectric ? "text-[#45BA50]" : "text-blue-500"
            )}
          >
            {contract.progress || "● Active Direct Payment"}
          </span>
        </div>
      </div>

      {/* Card Bottom: Elegant SVG Wave Sparkline */}
      <div className="absolute inset-x-0 bottom-0 h-14 pointer-events-none opacity-85 group-hover:opacity-100 transition-opacity">
        <svg
          viewBox="0 0 240 50"
          preserveAspectRatio="none"
          className="w-full h-full"
        >
          <defs>
            <linearGradient
              id={`sparkline-grad-${isDesktop ? "d-" : "m-"}${index}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor={curveColor} stopOpacity="0.25" />
              <stop offset="100%" stopColor={curveColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path
            d={`${contract.path || "M0,32 Q30,12 60,24 T120,10 T180,28 T240,16"} L240,50 L0,50 Z`}
            fill={`url(#sparkline-grad-${isDesktop ? "d-" : "m-"}${index})`}
          />
          <path
            d={contract.path || "M0,32 Q30,12 60,24 T120,10 T180,28 T240,16"}
            fill="none"
            stroke={curveColor}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </Link>
  );
}

/* ── Subcomponent: Top Trades 8-Item Grid ── */
function TopTradesGrid({ t }: { t: (k: any) => string }) {
  return (
    <div className="grid grid-cols-2 min-[320px]:grid-cols-4 gap-y-4 xs:gap-y-5 gap-x-2 sm:gap-x-4">
      {TOP_TRADES.map((trade) => {
        const Icon = trade.icon;
        if (trade.isComingSoon) {
          return (
            <div
              key={trade.category}
              className="flex flex-col items-center text-center opacity-60 select-none"
            >
              <div
                className={cx(
                  "w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-xs",
                  trade.iconBg,
                  trade.iconColor
                )}
              >
                <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <span className="text-caption-1-semibold font-bold text-text-primary mt-2 leading-tight truncate w-full px-0.5">
                {t(trade.nameKey)}
              </span>
              <span className="text-[10px] font-bold text-text-tertiary mt-0.5">
                {t("clientDash.soonShort")}
              </span>
            </div>
          );
        }

        return (
          <Link
            key={trade.category}
            href={`/client/search?category=${trade.category}`}
            className="flex flex-col items-center text-center group active:scale-90 transition-transform touch-manipulation"
          >
            <div
              className={cx(
                "w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-xs transition-transform group-hover:scale-105",
                trade.iconBg,
                trade.iconColor
              )}
            >
              <Icon className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <span className="text-caption-1-semibold font-bold text-text-primary mt-2 leading-tight truncate w-full px-0.5">
              {t(trade.nameKey)}
            </span>
            <span className="text-[10px] font-bold text-[#45BA50] mt-0.5">
              {trade.countText}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

export default function ClientDashboardContent({
  userData,
  activeContracts = [],
  recentJobs = [],
  payments = [],
  activeDisputes = [],
}: ClientDashboardContentProps) {
  const { t } = useLanguage();
  const [showBalance, setShowBalance] = useState(true);

  // Time Range Filter State: "all", "month", "quarter" (3 months)
  const [timeFilter, setTimeFilter] = useState<"all" | "month" | "quarter">("all");

  const filterCutoff = useMemo(() => {
    const now = new Date();
    if (timeFilter === "month") {
      return new Date(now.getFullYear(), now.getMonth(), 1);
    }
    if (timeFilter === "quarter") {
      const d = new Date();
      d.setDate(d.getDate() - 90);
      return d;
    }
    return null;
  }, [timeFilter]);

  // Contracts list mapped directly from REAL database contracts
  const displayContracts = useMemo(() => {
    return activeContracts.map((c, i) => {
      const isElectric = (c.worker_skills || []).some(
        (s: string) =>
          s.toLowerCase().includes("electric") ||
          s.toLowerCase().includes("dish") ||
          s.toLowerCase().includes("satellite")
      );
      const curveColor = i % 2 === 0 ? "#45BA50" : "#3B82F6";
      const proName = c.worker_name || "Verified Artisan";
      const jobTitle = c.job_title || "Contract Agreement";
      const budgetVal = c.budget ? Number(c.budget).toLocaleString() : "1,000";
      const progressText =
        c.job_status === "paid" || c.job_status === "closed"
          ? "✓ Completed & Paid"
          : c.job_status === "disputed"
          ? "⚠ Disputed Settlement"
          : "● Active Direct Payment";

      return {
        ...c,
        id: c.contract_id || c.id || `contract-${i}`,
        trade: jobTitle,
        proName,
        job_title: jobTitle,
        worker_name: proName,
        budgetVal,
        progress: progressText,
        curveColor,
        path:
          i % 2 === 0
            ? "M0,32 Q30,12 60,24 T120,10 T180,28 T240,16"
            : "M0,28 Q40,36 80,18 T140,24 T200,8 T240,20",
      };
    });
  }, [activeContracts]);

  // Filtered Contracts according to Time Window
  const filteredContracts = useMemo(() => {
    if (!filterCutoff) return displayContracts;
    return displayContracts.filter((c) => {
      const d = c.contract_created_at ? new Date(c.contract_created_at) : null;
      return d && d >= filterCutoff;
    });
  }, [displayContracts, filterCutoff]);

  // Filtered Jobs / Recent Requests according to Time Window
  const filteredJobs = useMemo(() => {
    if (!filterCutoff) return recentJobs;
    return recentJobs.filter((j) => {
      const d = j.created_at ? new Date(j.created_at) : null;
      return d && d >= filterCutoff;
    });
  }, [recentJobs, filterCutoff]);

  // Dynamic Spend Calculation based on Time Filter
  const totalBudget = activeContracts.reduce((sum, c) => {
    const v = parseFloat(String(c.budget || "0").replace(/[^0-9.]/g, ""));
    return sum + (isNaN(v) ? 0 : v);
  }, 0);

  const displayTotal = useMemo(() => {
    if (timeFilter === "all") {
      if (userData.totalSpent && userData.totalSpent > 0) return userData.totalSpent;
      const paymentSum = (payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      if (paymentSum > 0) return paymentSum;
      return totalBudget;
    }

    // Filter payments inside the date window
    const windowPayments = (payments || []).filter((p) => {
      const d = p.payment_created_at ? new Date(p.payment_created_at) : null;
      return d && filterCutoff && d >= filterCutoff;
    });

    const sum = windowPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    if (sum > 0) return sum;

    // Fallback to contracts created in that window
    return filteredContracts.reduce((s, c) => s + (Number(c.budget) || 0), 0);
  }, [timeFilter, userData.totalSpent, payments, filterCutoff, filteredContracts, totalBudget]);

  return (
    <div className="w-full max-w-2xl md:max-w-4xl mx-auto lg:max-w-none 2xl:max-w-[1600px] 2xl:mx-auto space-y-6 lg:space-y-8 pb-10 lg:pb-12 select-none">
      <ActiveDisputeAlertBanner role="client" disputes={activeDisputes} />
      
      {/* ── 1. TOTAL SPEND HEADER ── */}
      {/* 1A. Mobile & Tablet View: Responsive Spend Header (< lg) */}
      <section className="lg:hidden px-1 sm:px-2 pt-1">
        {/* Total Spend Label + Currency Switch Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-caption-1-semibold text-zinc-600 dark:text-zinc-300 font-bold uppercase tracking-wide text-[11px]">
              {timeFilter === "all" ? t("clientDash.spendAll") : timeFilter === "month" ? t("clientDash.spendMonth") : t("clientDash.spendQuarter")}
            </span>
            <button
              type="button"
              className="w-5 h-5 rounded-full bg-background-tertiary-default flex items-center justify-center text-text-secondary hover:text-text-primary active:scale-90 transition-transform"
              title={t("clientDash.currencyTitle")}
            >
              <RiArrowLeftRightLine className="w-3 h-3" />
            </button>
          </div>

          {/* Time Filter Pills */}
          <div className="flex items-center gap-1 p-0.5 rounded-xl bg-background-tertiary-default border border-border-button-default">
            <button
              type="button"
              onClick={() => setTimeFilter("all")}
              className={cx(
                "px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer",
                timeFilter === "all"
                  ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow-xs"
                  : "text-text-tertiary"
              )}
            >
              Total
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter("month")}
              className={cx(
                "px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer",
                timeFilter === "month"
                  ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow-xs"
                  : "text-text-tertiary"
              )}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter("quarter")}
              className={cx(
                "px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer",
                timeFilter === "quarter"
                  ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow-xs"
                  : "text-text-tertiary"
              )}
            >
              3 Mo
            </button>
          </div>
        </div>

        {/* Big Bold Spend + High-Contrast ETB + Eye Toggle + Circular Plus Action Button */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-title-1-medium sm:text-headline-medium text-text-primary font-black tracking-tight flex items-baseline">
              <span className="text-title-3-semibold sm:text-title-1-medium text-zinc-900 dark:text-white font-black mr-2 tracking-tight">
                ETB
              </span>
              {showBalance ? (
                <CountUp
                  to={displayTotal}
                  duration={1}
                  separator=","
                />
              ) : (
                <span>••••••••</span>
              )}
            </h1>

            {/* Eye Toggle Button */}
            <button
              type="button"
              onClick={() => setShowBalance(!showBalance)}
              aria-label={showBalance ? t("clientDash.hideBalanceAria") : t("clientDash.showBalanceAria")}
              className="p-1.5 rounded-full text-text-tertiary hover:text-text-primary active:scale-90 transition-transform cursor-pointer"
            >
              {showBalance ? (
                <RiEyeLine className="w-5 h-5" />
              ) : (
                <RiEyeOffLine className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* Black/Dark Circular Plus Button */}
          <Link
            href="/client/search"
            aria-label={t("clientDash.findHireAria")}
            className="w-12 h-12 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center shadow-md active:scale-90 hover:opacity-95 transition-all touch-manipulation shrink-0"
          >
            <RiAddLine className="w-6 h-6 stroke-[1.5]" />
          </Link>
        </div>
      </section>

      {/* 1B. Desktop View: Edge-to-Edge Widescreen Bento Banner with Date Filter (lg and up) */}
      <section className="hidden lg:grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Total Spend & Widescreen Stats Card (spans 8 cols) */}
        <div className="lg:col-span-8 rounded-3xl bg-background-secondary-default border border-border-button-default p-6 xl:p-8 shadow-xs flex flex-col justify-between relative overflow-hidden">
          {/* Subtle decorative background gradient */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-[#45BA50]/10 via-transparent to-transparent rounded-full blur-3xl pointer-events-none" />

          <div className="flex items-start justify-between relative z-10">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span className="text-caption-1-semibold text-zinc-600 dark:text-zinc-300 font-bold uppercase tracking-wider text-xs">
                  {timeFilter === "all" ? t("clientDash.spendAll") : timeFilter === "month" ? t("clientDash.spendMonth") : t("clientDash.spendQuarterFull")}
                </span>

                {/* Desktop Time Filter Segmented Control */}
                <div className="flex items-center gap-1 p-0.5 rounded-xl bg-background-tertiary-default/80 border border-border-button-default text-xs">
                  <button
                    type="button"
                    onClick={() => setTimeFilter("all")}
                    className={cx(
                      "px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer",
                      timeFilter === "all"
                        ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow-xs"
                        : "text-text-tertiary hover:text-text-primary"
                    )}
                  >
                    {t("clientDash.allTime")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimeFilter("month")}
                    className={cx(
                      "px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer",
                      timeFilter === "month"
                        ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow-xs"
                        : "text-text-tertiary hover:text-text-primary"
                    )}
                  >
                    {t("clientDash.thisMonth")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimeFilter("quarter")}
                    className={cx(
                      "px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer",
                      timeFilter === "quarter"
                        ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow-xs"
                        : "text-text-tertiary hover:text-text-primary"
                    )}
                  >
                    {t("clientDash.last3Months")}
                  </button>
                </div>

                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#45BA50]/15 text-[#45BA50] border border-[#45BA50]/30">
                  {t("clientDash.directPaymentsBadge")}
                </span>
              </div>

              <div className="flex items-baseline gap-3">
                <h1 className="text-4xl xl:text-5xl font-black text-text-primary tracking-tight flex items-baseline">
                  <span className="text-2xl xl:text-3xl text-zinc-900 dark:text-white font-black mr-2.5 tracking-tight">
                    ETB
                  </span>
                  {showBalance ? (
                    <CountUp
                      to={displayTotal}
                      duration={1}
                      separator=","
                    />
                  ) : (
                    <span>••••••••</span>
                  )}
                </h1>
                <button
                  type="button"
                  onClick={() => setShowBalance(!showBalance)}
                  className="p-2 rounded-full text-text-tertiary hover:text-text-primary hover:bg-background-tertiary-default transition-colors cursor-pointer"
                  title={showBalance ? t("clientDash.hideAmountTitle") : t("clientDash.showAmountTitle")}
                >
                  {showBalance ? (
                    <RiEyeLine className="w-5 h-5" />
                  ) : (
                    <RiEyeOffLine className="w-5 h-5" />
                  )}
                </button>
              </div>
              <p className="text-caption-1-semibold text-text-tertiary mt-2">
                {t("clientDash.disbursementDesc")}
              </p>
            </div>

            {/* Verified Status Badge */}
            <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-background-primary-default border border-border-button-default shadow-xs">
              <RiShieldCheckFill className="w-5 h-5 text-[#45BA50]" />
              <div>
                <p className="text-xs font-bold text-text-primary leading-none">{t("clientDash.faydaIdVerified")}</p>
                <p className="text-[10px] text-text-tertiary mt-1">{t("clientDash.directClientAcc")}</p>
              </div>
            </div>
          </div>

          {/* Metric Quick Stats row */}
          <div className="grid grid-cols-3 gap-4 pt-6 mt-6 border-t border-border-separator-border relative z-10">
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-text-tertiary">{t("clientDash.activeContracts")}</p>
              <p className="text-xl font-black text-text-primary">
                {filteredContracts.length} <span className="text-xs font-semibold text-[#45BA50]">{t("clientDash.inProgress")}</span>
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-text-tertiary">{t("clientDash.completedProjects")}</p>
              <p className="text-xl font-black text-text-primary">
                {userData.completedProjects || 0} <span className="text-xs font-semibold text-text-tertiary">{t("clientDash.delivered")}</span>
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-text-tertiary">{t("clientDash.paymentPolicy")}</p>
              <p className="text-xl font-black text-[#45BA50]">
                100% <span className="text-xs font-semibold text-text-secondary">{t("clientDash.directZeroEscrow")}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Right: Quick Action Launchpad (spans 4 cols) */}
        <div className="lg:col-span-4 rounded-3xl bg-[#101b13] dark:bg-[#0c160e] text-white p-6 xl:p-8 shadow-xs flex flex-col justify-between border border-[#45BA50]/30 relative overflow-hidden">
          <div className="relative z-10">
            <div className="w-11 h-11 rounded-2xl bg-[#45BA50] text-zinc-950 flex items-center justify-center font-bold mb-4 shadow-sm">
              <RiAddLine className="w-6 h-6 stroke-[2]" />
            </div>
            <h3 className="text-title-2-medium font-bold text-white leading-tight">
              {t("clientDash.hireArtisanTitle")}
            </h3>
            <p className="text-xs text-zinc-300 mt-1.5 leading-relaxed">
              {t("clientDash.hireArtisanDesc")}
            </p>
          </div>

          <div className="space-y-2.5 mt-6 relative z-10">
            <Link
              href="/client/search"
              className="w-full h-11 rounded-2xl bg-[#45BA50] hover:bg-[#3ea848] text-zinc-950 font-bold text-caption-1-semibold flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              <RiAddLine className="w-4 h-4 stroke-[2]" />
              <span>{t("clientDash.findHireBtn")}</span>
            </Link>
            <Link
              href="/client/history"
              className="w-full h-10 rounded-2xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs flex items-center justify-center transition-colors"
            >
              <span>{t("clientDash.viewHistoryBtn")}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ── 2. MOBILE SECTIONS (< lg) ── */}
      <div className="space-y-6 lg:hidden">
        {/* Mobile "My Contracts" Carousel */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1 sm:px-2">
            <h2 className="text-headline-medium font-bold text-text-primary">
              {t("clientDash.myContractsTitle", { count: filteredContracts.length })}
            </h2>
            <Link
              href="/client/contracts"
              className="text-xs sm:text-sm font-bold text-[#45BA50] dark:text-[#a4fe47] hover:underline transition-colors flex items-center"
            >
              <span>{t("clientDash.viewDetails")}</span>
              <RiArrowRightSLine className="w-4 h-4 ml-0.5" />
            </Link>
          </div>

          {filteredContracts.length > 0 ? (
            <div className="flex gap-3.5 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 py-1 snap-x">
              {filteredContracts.map((contract, i) => (
                <ContractCard
                  key={contract.id || i}
                  contract={contract}
                  index={i}
                  isDesktop={false}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl bg-background-secondary-default border border-border-button-default p-6 text-center space-y-2">
              <EmptyStateIllustration kind="contracts" className="w-24 h-18 mx-auto text-text-tertiary" />
              <p className="text-body-medium font-bold text-text-primary">{t("clientDash.noContracts")}</p>
              <p className="text-caption-1-semibold text-text-tertiary text-xs">
                {timeFilter === "all"
                  ? t("clientDash.noContractsAll")
                  : t("clientDash.noContractsPeriod")}
              </p>
              <Link
                href="/client/search"
                className="inline-flex items-center gap-1.5 mt-2 px-4 py-2 rounded-xl bg-[#45BA50] text-zinc-950 font-bold text-xs"
              >
                <RiAddLine className="w-4 h-4 stroke-[2]" />
                <span>{t("search.bookArtisan")}</span>
              </Link>
            </div>
          )}
        </section>

        {/* Mobile "Today Top Movers" */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1 sm:px-2">
            <h2 className="text-headline-medium font-bold text-text-primary">
              {t("clientDash.topMovers")}
            </h2>
            <Link
              href="/client/search"
              className="text-xs sm:text-sm font-bold text-[#45BA50] dark:text-[#a4fe47] hover:underline transition-colors"
            >
              {t("clientDash.seeAll")}
            </Link>
          </div>

          <div className="rounded-3xl bg-background-secondary-default border border-border-button-default p-4 sm:p-6 shadow-xs">
            <TopTradesGrid t={t} />
          </div>
        </section>

        {/* Mobile "Recent Requests" */}
        {filteredJobs.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1 sm:px-2">
              <h2 className="text-headline-medium font-bold text-text-primary">
                {t("clientDash.recentRequestsTitle", { count: filteredJobs.length })}
              </h2>
              <Link
                href="/client/history"
                className="text-xs sm:text-sm font-bold text-[#45BA50] dark:text-[#a4fe47] hover:underline transition-colors flex items-center gap-0.5"
              >
                <span>{t("clientDash.history")}</span>
                <RiArrowRightSLine className="w-4 h-4" />
              </Link>
            </div>

            <div className="rounded-3xl bg-background-secondary-default border border-border-button-default p-4 divide-y divide-border-separator-border shadow-xs">
              {filteredJobs.slice(0, 4).map((job) => (
                <div
                  key={job.id}
                  className="py-3 flex items-center justify-between gap-3 first:pt-1 last:pb-1"
                >
                  <div className="min-w-0">
                    <p className="text-body-medium font-bold text-text-primary truncate">
                      {job.title}
                    </p>
                    <p className="text-caption-1-semibold text-text-tertiary">
                      {job.created_at
                        ? new Date(job.created_at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })
                        : t("clientDash.recent")}
                    </p>
                  </div>
                  <Chip
                    variant="caption"
                    color={
                      job.status === "completed" || job.status === "paid" || job.status === "closed"
                        ? "lime"
                        : job.status === "pending"
                        ? "yellow"
                        : job.status === "rejected" || job.status === "cancelled"
                        ? "rose"
                        : "blue"
                    }
                  >
                    {job.status === "completed" || job.status === "paid" || job.status === "closed"
                      ? t("clientDash.completed")
                      : job.status === "pending"
                      ? "Pending"
                      : job.status === "accepted"
                      ? "Accepted"
                      : job.status === "rejected"
                      ? "Declined"
                      : job.status === "cancelled"
                      ? "Cancelled"
                      : t("clientDash.inProgress")}
                  </Chip>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* ── 3. DESKTOP WIDESCREEN BENTO BODY (lg and up) ── */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-6 xl:gap-8 items-start">
        {/* Left Column (spans 8 cols): My Contracts Grid + Recent Requests Table */}
        <div className="lg:col-span-8 space-y-8">
          {/* Desktop Contracts Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-headline-medium font-bold text-text-primary">
                  {t("clientDash.myContractsTitle", { count: filteredContracts.length })}
                </h2>
                <p className="text-caption-1-semibold text-text-tertiary mt-0.5">
                  {t("clientDash.myContractsSub")}
                </p>
              </div>
              <Link
                href="/client/contracts"
                className="text-xs font-bold text-[#45BA50] dark:text-[#a4fe47] hover:underline transition-colors flex items-center gap-1"
              >
                <span>{t("clientDash.viewAllContracts")}</span>
                <RiArrowRightSLine className="w-4 h-4" />
              </Link>
            </div>

            {/* Grid of Contract Cards Filling Width */}
            {filteredContracts.length > 0 ? (
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredContracts.map((contract, i) => (
                  <ContractCard
                    key={contract.id || i}
                    contract={contract}
                    index={i}
                    isDesktop={true}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-3xl bg-background-secondary-default border border-border-button-default p-8 text-center space-y-2">
                <p className="text-body-medium font-bold text-text-primary">{t("clientDash.noContracts")}</p>
                <p className="text-caption-1-semibold text-text-tertiary">
                  {timeFilter === "all"
                    ? t("clientDash.noContractsAll")
                    : t("clientDash.noContractsPeriod")}
                </p>
                <Link
                  href="/client/search"
                  className="inline-flex items-center gap-1.5 mt-2 px-4 py-2 rounded-xl bg-[#45BA50] text-zinc-950 font-bold text-xs"
                >
                  <RiAddLine className="w-4 h-4 stroke-[2]" />
                  <span>{t("clientDash.hireArtisanTitle")}</span>
                </Link>
              </div>
            )}
          </section>

          {/* Desktop Expanded Recent Requests Table Card */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-headline-medium font-bold text-text-primary">
                  {t("clientDash.recentRequestsTitle", { count: filteredJobs.length })}
                </h2>
                <p className="text-caption-1-semibold text-text-tertiary mt-0.5">
                  {t("clientDash.recentRequestsSub")}
                </p>
              </div>
              <Link
                href="/client/history"
                className="text-xs font-bold text-[#45BA50] dark:text-[#a4fe47] hover:underline transition-colors flex items-center gap-0.5"
              >
                <span>{t("clientDash.fullHistory")}</span>
                <RiArrowRightSLine className="w-4 h-4" />
              </Link>
            </div>

            <div className="rounded-3xl bg-background-secondary-default border border-border-button-default shadow-xs overflow-hidden">
              <div className="divide-y divide-border-separator-border">
                {filteredJobs.length > 0 ? (
                  filteredJobs.slice(0, 5).map((job) => (
                    <div
                      key={job.id}
                      className="px-6 py-4 flex items-center justify-between hover:bg-background-tertiary-default/50 transition-colors"
                    >
                      <div className="min-w-0 pr-4">
                        <p className="text-body-medium font-bold text-text-primary truncate">
                          {job.title}
                        </p>
                        <p className="text-caption-1-semibold text-text-tertiary flex items-center gap-2 mt-0.5">
                          <span>
                            {job.created_at
                              ? new Date(job.created_at).toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })
                              : t("clientDash.recent")}
                          </span>
                          {job.budget && (
                            <>
                              <span>•</span>
                              <span className="font-semibold text-text-secondary">
                                ETB {Number(job.budget).toLocaleString()}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <Chip
                          variant="caption"
                          color={
                            job.status === "completed" || job.status === "paid" || job.status === "closed"
                              ? "lime"
                              : job.status === "pending"
                              ? "yellow"
                              : job.status === "rejected" || job.status === "cancelled"
                              ? "rose"
                              : "blue"
                          }
                        >
                          {job.status === "completed" || job.status === "paid" || job.status === "closed"
                            ? t("clientDash.completed")
                            : job.status === "pending"
                            ? "Pending"
                            : job.status === "accepted"
                            ? "Accepted"
                            : job.status === "rejected"
                            ? "Declined"
                            : job.status === "cancelled"
                            ? "Cancelled"
                            : t("clientDash.inProgress")}
                        </Chip>
                        <Link
                          href="/client/history"
                          className="p-1.5 rounded-full hover:bg-background-tertiary-default text-text-tertiary hover:text-text-primary transition-colors"
                          title={t("clientDash.viewHistoryTitle")}
                        >
                          <RiArrowRightSLine className="w-5 h-5" />
                        </Link>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-8 text-center">
                    <p className="text-body-medium font-bold text-text-primary">{t("clientDash.noRequests")}</p>
                    <p className="text-caption-1-semibold text-text-tertiary mt-1">
                      {timeFilter === "all"
                        ? t("clientDash.noRequestsAll")
                        : t("clientDash.noRequestsPeriod")}
                    </p>
                    <Link
                      href="/client/search"
                      className="inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-xl bg-[#45BA50] text-zinc-950 font-bold text-xs"
                    >
                      <RiAddLine className="w-4 h-4 stroke-[2]" />
                      <span>{t("search.bookArtisan")}</span>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Right Column (spans 4 cols): Today Top Movers + Direct Payment Safety + Quick Links */}
        <div className="lg:col-span-4 space-y-6">
          {/* Top Movers 8-Trade Box */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-headline-medium font-bold text-text-primary">
                {t("clientDash.topMovers")}
              </h2>
              <Link
                href="/client/search"
                className="text-xs font-bold text-[#45BA50] dark:text-[#a4fe47] hover:underline transition-colors"
              >
                {t("clientDash.seeAll")}
              </Link>
            </div>

            <div className="rounded-3xl bg-background-secondary-default border border-border-button-default p-5 xl:p-6 shadow-xs">
              <TopTradesGrid t={t} />
            </div>
          </section>

          {/* Desktop-Only Component: DireSkill Direct Payment & Safety Card */}
          <div className="rounded-3xl bg-background-secondary-default border border-border-button-default p-5 xl:p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#18261b] text-[#45BA50] flex items-center justify-center">
                <RiShieldCheckFill className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-body-medium font-bold text-text-primary">
                  {t("clientDash.safetyTitle")}
                </h3>
                <p className="text-caption-1-semibold text-text-tertiary">
                  {t("clientDash.safetySub")}
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-start gap-2.5">
                <RiBankCardLine className="w-4 h-4 text-[#45BA50] shrink-0 mt-0.5" />
                <p className="text-caption-1-semibold text-text-secondary leading-snug">
                  <strong className="text-text-primary font-bold">{t("clientDash.safety1Title")}</strong> {t("clientDash.safety1Desc")}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <RiCheckDoubleLine className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                <p className="text-caption-1-semibold text-text-secondary leading-snug">
                  <strong className="text-text-primary font-bold">{t("clientDash.safety2Title")}</strong> {t("clientDash.safety2Desc")}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <RiFilePaperLine className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-caption-1-semibold text-text-secondary leading-snug">
                  <strong className="text-text-primary font-bold">{t("clientDash.safety3Title")}</strong> {t("clientDash.safety3Desc")}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-border-separator-border flex items-center justify-between">
              <Link
                href="/client/support"
                className="text-xs font-bold text-[#45BA50] dark:text-[#a4fe47] hover:underline flex items-center gap-1"
              >
                <RiCustomerService2Line className="w-4 h-4" />
                <span>{t("clientDash.support247")}</span>
              </Link>
              <Link
                href="/client/history"
                className="text-xs font-semibold text-text-tertiary hover:text-text-primary transition-colors"
              >
                {t("clientDash.auditHistory")}
              </Link>
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="rounded-3xl bg-background-secondary-default border border-border-button-default p-4 shadow-xs">
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/client/search"
                className="p-3 rounded-2xl bg-background-tertiary-default/50 hover:bg-background-tertiary-default text-text-primary font-bold text-caption-1-semibold flex flex-col items-center text-center gap-1.5 transition-colors"
              >
                <RiCompass3Line className="w-5 h-5 text-[#45BA50]" />
                <span>{t("clientDash.findWorkers")}</span>
              </Link>
              <Link
                href="/client/history"
                className="p-3 rounded-2xl bg-background-tertiary-default/50 hover:bg-background-tertiary-default text-text-primary font-bold text-caption-1-semibold flex flex-col items-center text-center gap-1.5 transition-colors"
              >
                <RiFileTextLine className="w-5 h-5 text-blue-500" />
                <span>{t("clientDash.allReceipts")}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
