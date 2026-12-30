"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import {
  WORKER_TRADE_BANNERS,
  WorkerTradeKey,
  TradeBannerMeta,
  resolveTradeBanner,
} from "@/lib/trade-banners";
import {
  RiSettings4Line,
  RiPieChartLine,
  RiCameraLine,
  RiSparklingFill,
  RiShieldCheckFill,
} from "@remixicon/react";

interface WorkerTradeHeroBannerProps {
  user: {
    name: string;
    email: string;
    role: "client" | "worker";
    initials: string;
    avatarUrl?: string | null;
    is_verified?: boolean;
    dateOfBirth?: string;
  };
  skills?: string[] | string | null;
  bio?: string | null;
  totalJobs?: number | string;
  initialTradeKey?: WorkerTradeKey;
  onTradeChange?: (trade: TradeBannerMeta) => void;
  className?: string;
}

export default function WorkerTradeHeroBanner({
  user,
  skills,
  bio,
  totalJobs = "0",
  initialTradeKey,
  onTradeChange,
  className = "",
}: WorkerTradeHeroBannerProps) {
  const { t } = useLanguage();
  const isWorker = String(user?.role || "").toLowerCase() === "worker";
  const activeTrade = isWorker
    ? (initialTradeKey
        ? WORKER_TRADE_BANNERS[initialTradeKey]
        : resolveTradeBanner(skills, bio))
    : {
        key: "house-finishing" as WorkerTradeKey,
        title: t("profile.banner.clientShort"),
        shortTitle: t("profile.banner.clientShort"),
        bannerUrl: "/images/client_project_hero.jpg",
        alt: t("profile.banner.clientShort"),
        iconName: "home",
        badgeLabel: t("profile.banner.clientShort"),
        accentColor: "#10b981",
        gradientOverlay: "from-emerald-950/80 via-zinc-950/40 to-transparent",
        keywords: [],
      };

  const settingsHref = isWorker ? "/worker/profile/settings" : "/client/profile/settings";
  const statsHref = isWorker ? "/worker/earnings" : "/client/dashboard";

  return (
    <div className={`w-full font-['Inter',system-ui,sans-serif] ${className}`}>
      {/* ── 1. CLEAN COVER HERO BANNER (Flush to mobile edges, rounded on desktop) ── */}
      <div className="relative w-full h-52 sm:h-64 md:h-72 rounded-b-3xl sm:rounded-[2.5rem] overflow-hidden bg-background-secondary-default shadow-xl border-b sm:border border-border-button-default">
        {/* Pure High-Resolution Cover Image - NO text overlaid */}
        <img
          src={isWorker ? activeTrade.bannerUrl : "/images/client_project_hero.jpg"}
          alt={isWorker ? activeTrade.alt : t("profile.banner.clientShort")}
          className="w-full h-full object-cover select-none"
        />

        {/* Minimal Subtle Edge Vignette */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/35 pointer-events-none" />
      </div>

      {/* ── 2. AVATAR & OVERLAPPING ACTION CONTROLS (Settings Cog - Avatar - Earnings Chart) ── */}
      <div className="relative -mt-14 sm:-mt-16 flex items-center justify-center gap-4 sm:gap-6 z-20 px-4">
        {/* Left Floating Circular Button: Settings Gear */}
        <Link
          href={settingsHref}
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-background-primary-default hover:bg-background-secondary-default text-text-primary flex items-center justify-center shadow-xl border border-border-button-default active:scale-90 transition-all shrink-0 cursor-pointer"
          title={t("profile.banner.accountSettings")}
          aria-label={t("profile.banner.accountSettings")}
        >
          <RiSettings4Line className="w-5 h-5 sm:w-6 sm:h-6 text-text-secondary" />
        </Link>

        {/* Center: Circular Profile Avatar with Share/Upload Action Icon */}
        <div className="relative shrink-0">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-background bg-background-secondary-default shadow-2xl overflow-hidden flex items-center justify-center">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-2xl sm:text-3xl font-black text-text-primary">
                {user.initials}
              </span>
            )}
          </div>

          {/* Small Camera / Edit Photo Badge on Avatar bottom-right */}
          <Link
            href={settingsHref}
            className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-background-secondary-default hover:bg-background-tertiary-default text-text-primary flex items-center justify-center border-2 border-background shadow-md active:scale-90 transition-all cursor-pointer"
            title={t("profile.banner.editPhoto")}
            aria-label={t("profile.banner.editPhoto")}
          >
            <RiCameraLine className="w-4 h-4 text-text-secondary" />
          </Link>
        </div>

        {/* Right Floating Circular Button: Pie Chart / Earnings Stats */}
        <Link
          href={statsHref}
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-background-primary-default hover:bg-background-secondary-default text-text-primary flex items-center justify-center shadow-xl border border-border-button-default active:scale-90 transition-all shrink-0 cursor-pointer"
          title={t("profile.banner.earningsAnalytics")}
          aria-label={t("profile.banner.earningsAnalytics")}
        >
          <RiPieChartLine className="w-5 h-5 sm:w-6 sm:h-6 text-text-secondary" />
        </Link>
      </div>

      {/* ── 3. CLEAN IDENTITY BLOCK (Trade Pill Badge, Big Bold Name, Fayda Verification) ── */}
      <div className="flex flex-col items-center text-center mt-3.5 space-y-1.5 px-4 mb-2">
        {/* Role Pill Badge */}
        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border border-accent-500/30 bg-accent-500/10 text-accent-700 dark:text-accent-300 text-xs font-bold uppercase tracking-wider">
          <RiSparklingFill className="w-3.5 h-3.5 text-accent-600 shrink-0" />
          <span>{isWorker ? `Worker • ${activeTrade.shortTitle}` : "Client"}</span>
        </div>

        {/* Big Bold Clean Name */}
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-text-primary">
          {user.name || t("profile.fallback.pro")}
        </h1>

        {/* ── Total Jobs / Hires Counter ── */}
        <div className="flex flex-col items-center justify-center pt-2">
          <span className="text-xl sm:text-2xl font-black text-text-primary tracking-tight">
            {totalJobs}
          </span>
          <span className="text-[11px] font-bold text-text-secondary">
            {isWorker ? t("profile.banner.totalJobs") : t("profile.banner.totalHires")}
          </span>
        </div>

        {user.is_verified && (
          <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 pt-1">
            <RiShieldCheckFill className="size-3.5" />
            <span>{t("profile.banner.biometricVerified")}</span>
          </div>
        )}
      </div>
    </div>
  );
}
