"use client";

import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import { useLanguage } from "@/context/LanguageContext";
import MobileNav from "@/components/shell/MobileNav";
import Sidebar from "@/components/shell/Sidebar";
import NotificationBell from "@/components/shell/NotificationBell";
import DireSkillLogo from "@/components/shell/DireSkillLogo";
import ContractSetupPrompt from "@/components/ContractSetupPrompt";
import Link from "next/link";
import FirstTimeOnboardingModal from "@/components/onboarding/FirstTimeOnboardingModal";
import { Sun, Moon, ChevronRight, User, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: React.ReactNode;
  role: "client" | "worker";
  userEmail?: string | null;
  contractSetupComplete?: boolean;
  contractSetupHref?: string;
}

// Build breadcrumb label from the current path segment
function useBreadcrumb() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);
  return segments.map((seg) =>
    seg.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export default function AppShell({
  children,
  role,
  userEmail,
  contractSetupComplete = true,
  contractSetupHref,
}: AppShellProps) {
  const { theme, setTheme } = useTheme();
  const { t, tSafe, language, setLanguage } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [collapsed, setCollapsed] = useState(true);
  const [headerVisible, setHeaderVisible] = useState(true);
  const breadcrumbs = useBreadcrumb();
  const pathname = usePathname();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Smart auto-hiding header: hides when scrolling down, reappears when scrolling back up
  useEffect(() => {
    let lastScrollY = window.scrollY;

    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY <= 15) {
        setHeaderVisible(true);
      } else if (currentScrollY > lastScrollY + 6) {
        // Scrolling down -> hide header
        setHeaderVisible(false);
      } else if (currentScrollY < lastScrollY - 6) {
        // Scrolling back up (swiping down) -> reveal header
        setHeaderVisible(true);
      }
      lastScrollY = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  if (!mounted) return null;

  const isProfilePage = pathname === "/client/profile" || pathname === "/worker/profile";
  const isChatRoute = /^\/(?:client|worker)\/messages(?:\/|$)/.test(pathname);
  const isFullBleedPage =
    isProfilePage ||
    /^\/(client\/worker\/|client\/messages(\/|$)|worker\/messages(\/|$)|contracts\/|client\/search(\/|$))/.test(pathname);

  // Derive localized current page title for mobile header
  const getPageTitle = () => {
    if (pathname.includes("/notifications")) return t("nav.notifications");
    if (pathname.includes("/dashboard")) return t("nav.dashboard");
    if (pathname.includes("/search")) return t("nav.search");
    if (pathname.includes("/gigs")) return t("nav.mygigs");
    if (pathname.includes("/jobs")) return t("nav.myjobs");
    if (pathname.includes("/community")) return t("nav.community");
    if (pathname.includes("/messages")) return t("nav.chat");
    if (pathname.includes("/profile/settings")) return t("nav.settings");
    if (pathname.includes("/profile")) return t("nav.profile");
    if (pathname.includes("/contract-setup")) return t("profile.menu.securityPin");
    if (pathname.includes("/contracts")) return t("nav.contracts");
    if (pathname.includes("/payments")) return t("nav.payments");
    if (pathname.includes("/earnings")) return t("nav.earnings");
    if (pathname.includes("/history")) return t("nav.history");
    if (pathname.includes("/pay")) return t("nav.pay");
    if (pathname.includes("/rate")) return t("nav.rate");
    if (pathname.includes("/support")) return t("nav.support");
    if (pathname.includes("/appeals")) return t("nav.appeals");
    if (pathname.includes("/disputes")) return t("nav.disputes");

    const currentCrumb = breadcrumbs[breadcrumbs.length - 1];
    return currentCrumb && currentCrumb.length > 20 ? t("nav.details") : currentCrumb || t("app.title");
  };
  const pageTitle = getPageTitle();

  const getTranslatedBreadcrumb = () => {
    const rawSeg = pathname.split("/").filter(Boolean).pop() || "";
    const seg = rawSeg.toLowerCase();
    const map: Record<string, string> = {
      dashboard: t("nav.dashboard"),
      search: t("nav.search"),
      gigs: t("nav.mygigs"),
      jobs: t("nav.myjobs"),
      community: t("nav.community"),
      messages: t("nav.chat"),
      settings: t("nav.settings"),
      profile: t("nav.profile"),
      "contract-setup": t("profile.menu.securityPin"),
      contracts: t("nav.contracts"),
      payments: t("nav.payments"),
      earnings: t("nav.earnings"),
      history: t("nav.history"),
      pay: t("nav.pay"),
      rate: t("nav.rate"),
      support: t("nav.support"),
      appeals: t("nav.appeals"),
      disputes: t("nav.disputes"),
      notifications: t("nav.notifications"),
      new: t("nav.new"),
      "pending-verification": tSafe("nav.verification", "Verification"),
    };
    if (map[seg]) return map[seg];
    const last = breadcrumbs[breadcrumbs.length - 1];
    if (!last) return "";
    return last.length > 20 ? t("nav.details") : last;
  };
  const breadcrumbLabel = getTranslatedBreadcrumb();

  // sidebar widths kept in sync with Sidebar.tsx
  const sidebarW = collapsed ? "lg:ml-[68px]" : "lg:ml-64";

  return (
    <div
      className={cn(
        "text-foreground",
        isChatRoute ? "h-dvh overflow-hidden bg-background-full" : "min-h-screen bg-background"
      )}
    >
      <ContractSetupPrompt
        completed={contractSetupComplete}
        setupHref={contractSetupHref || (role === "worker" ? "/worker/contract-setup" : "/client/contract-setup")}
      />

      {/* ── Fixed Sidebar (desktop only) ── */}
      <Sidebar
        role={role}
        userEmail={userEmail}
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
      />

      {/* ── Content area shifts right to make room for fixed sidebar ── */}
      <div
        className={cn(
          "flex flex-col transition-all duration-300",
          isChatRoute ? "h-full min-h-0" : "min-h-screen",
          sidebarW
        )}
      >

        {/* ── Auto-Hiding Top Header (Hides when scrolling down, reappears when scrolling back up) ── */}
        <header
          className={cn(
            "sticky top-0 z-30 w-full backdrop-blur-xl border-b border-border/80 transition-transform duration-300 ease-in-out will-change-transform",
            isChatRoute ? "bg-background-full/95 border-separator-border" : "bg-background/95",
            headerVisible ? "translate-y-0" : "-translate-y-full"
          )}
        >
          {/* Mobile Top Navigation (< lg): Left: Logo | Center: Redesigned Bold Title | Right: NotificationBell */}
          <div className="lg:hidden flex items-center justify-between h-10 px-3">
            <div className="w-8 flex items-center justify-start shrink-0">
              <DireSkillLogo variant="color" iconSize={26} href={`/${role}/dashboard`} showWordmark={false} />
            </div>

            <div className="flex-1 flex items-center justify-center min-w-0 px-2 text-center">
              <h1 className="text-base sm:text-lg font-black text-foreground tracking-tight truncate">
                {pageTitle}
              </h1>
            </div>

            <div className="w-8 flex items-center justify-end shrink-0">
              <NotificationBell role={role} />
            </div>
          </div>

          {/* Desktop Top Navigation (>= lg) */}
          <div className="hidden lg:flex items-center justify-between h-14 px-6">
            {/* Left: Brand & Desktop Title / Breadcrumb */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="shrink-0 flex items-center">
                <DireSkillLogo variant="color" iconSize={28} href={`/${role}/dashboard`} showWordmark={false} />
              </div>

              <div className="flex items-center gap-2.5 ml-2">
                <h1 className="text-xl font-black text-foreground tracking-tight">
                  {pageTitle}
                </h1>
                {breadcrumbs.length > 1 && breadcrumbLabel && (
                  <nav className="flex items-center gap-1 text-xs text-muted-foreground">
                    <ChevronRight size={13} className="text-border" />
                    <span>{breadcrumbLabel}</span>
                  </nav>
                )}
              </div>
            </div>

            {/* Right: Controls (Desktop Language Switcher, NotificationBell, Theme Toggle) */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center bg-muted/80 rounded-full p-0.5 gap-0.5 border border-border/80">
                <button
                  onClick={() => setLanguage("en")}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-bold transition-all",
                    language === "en"
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  EN
                </button>
                <button
                  onClick={() => setLanguage("am")}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-bold transition-all",
                    language === "am"
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  አማ
                </button>
                <button
                  onClick={() => setLanguage("om")}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-bold transition-all",
                    language === "om"
                      ? "bg-foreground text-background shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  OM
                </button>
              </div>

              {/* Notification bell */}
              <div id="tour-notifications">
                <NotificationBell role={role} />
              </div>

              {/* Theme toggle */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="rounded-full text-muted-foreground hover:text-foreground h-9 w-9"
                title={t("common.toggleTheme")}
              >
                {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
              </Button>
            </div>
          </div>
        </header>

        {/* ── Main Content ── */}
        <main
          className={cn(
            "flex-1 w-full overflow-x-clip flex flex-col",
            isChatRoute && "min-h-0 overflow-hidden"
          )}
        >
          {isFullBleedPage ? (
            <div
              className={cn(
                "w-full flex-1 flex flex-col",
                isChatRoute ? "min-h-0 pb-0" : "pb-20 sm:pb-24 lg:pb-0"
              )}
            >
              {children}
            </div>
          ) : (
            <div className="w-full max-w-[1600px] mx-auto px-3 xs:px-4 sm:px-6 lg:px-8 xl:px-10 pt-1.5 pb-20 sm:pb-24 lg:py-8">
              {children}
            </div>
          )}
        </main>

        {/* ── Mobile Bottom Nav ── */}
        <MobileNav role={role} />

        {/* ── First-Time User Onboarding ── */}
        <FirstTimeOnboardingModal
          userRole={role}
          userName={userEmail ? userEmail.split("@")[0] : ""}
        />
      </div>
    </div>
  );
}
