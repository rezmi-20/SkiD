"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, MotionConfig } from "framer-motion";
import { useLanguage } from "@/context/LanguageContext";
import {
  Home,
  Search,
  Briefcase,
  User,
  Users,
  MessageSquare,
} from "lucide-react";
import { cx } from "@/utils/cx";
import { triggerHaptic } from "@/lib/haptics";
import { useScrollDirection } from "@/hooks/useNavigationMechanics";
import { isFocusModeRoute } from "@/lib/navigation-focus";
import TabShortcutMenu, { type TabShortcutItem } from "@/components/shell/TabShortcutMenu";

interface MobileNavProps {
  role: "client" | "worker";
}

const NAV_EASE = [0.32, 0.72, 0, 1] as const;

export default function MobileNav({ role }: MobileNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useLanguage();
  const { direction, scrollY } = useScrollDirection(10);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [pendingJobsCount, setPendingJobsCount] = useState<number>(0);
  const [shortcutState, setShortcutState] = useState<{
    open: boolean;
    title: string;
    items: TabShortcutItem[];
  }>({ open: false, title: "", items: [] });

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);

  useEffect(() => {
    let isMounted = true;
    const fetchBadges = async () => {
      try {
        const msgRes = await fetch("/api/messages/unread-count", { cache: "no-store" });
        if (msgRes.ok) {
          const data = await msgRes.json();
          if (isMounted && typeof data.count === "number") {
            setUnreadCount(data.count);
          }
        }
      } catch {
        // Ignore transient failures
      }

      if (role === "worker") {
        try {
          const jobsRes = await fetch("/api/jobs", { cache: "no-store" });
          if (jobsRes.ok) {
            const jobsData = await jobsRes.json();
            if (isMounted && Array.isArray(jobsData.jobs)) {
              const pending = jobsData.jobs.filter(
                (j: { status?: string }) => String(j.status || "").toLowerCase() === "pending",
              ).length;
              setPendingJobsCount(pending);
            }
          }
        } catch {
          // Ignore transient failures
        }
      }
    };

    fetchBadges();
    const interval = setInterval(fetchBadges, 6000);
    const handleUpdate = () => fetchBadges();
    window.addEventListener("messages:refresh", handleUpdate);
    window.addEventListener("jobs:refresh", handleUpdate);
    window.addEventListener("focus", handleUpdate);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener("messages:refresh", handleUpdate);
      window.removeEventListener("jobs:refresh", handleUpdate);
      window.removeEventListener("focus", handleUpdate);
    };
  }, [role, pathname]);

  if (isFocusModeRoute(pathname)) {
    return null;
  }

  const isHome = pathname === `/${role}/dashboard`;
  const isCommunity = pathname?.startsWith(`/${role}/community`);
  const isSearch =
    pathname?.startsWith(role === "worker" ? "/worker/gigs" : "/client/search") ||
    pathname?.startsWith("/worker/jobs");
  const isMessages = pathname === `/${role}/messages`;
  const isProfile = pathname?.startsWith(`/${role}/profile`);

  const navItems: {
    id: string;
    tourId: string;
    label: string;
    href: string;
    icon: typeof Home;
    isActive: boolean;
    badge?: number;
    shortcuts: TabShortcutItem[];
  }[] = [
    {
      id: "home",
      tourId: "tour-home",
      label: t("nav.home") || "Home",
      href: `/${role}/dashboard`,
      icon: Home,
      isActive: isHome,
      shortcuts: [
        { label: "Dashboard", href: `/${role}/dashboard` },
        { label: "Notifications", href: `/${role}/notifications` },
      ],
    },
    {
      id: "community",
      tourId: "tour-community",
      label: t("nav.feed") || "Feed",
      href: `/${role}/community`,
      icon: Users,
      isActive: isCommunity,
      shortcuts: [
        { label: "Community Feed", href: `/${role}/community` },
        { label: "My Profile", href: `/${role}/profile` },
      ],
    },
    {
      id: "search",
      tourId: role === "worker" ? "tour-gigs" : "tour-search",
      label: role === "worker" ? t("nav.mygigs") || "Gigs" : t("nav.search") || "Search",
      href: role === "worker" ? "/worker/gigs" : "/client/search",
      icon: role === "worker" ? Briefcase : Search,
      isActive: isSearch,
      badge: role === "worker" ? pendingJobsCount : 0,
      shortcuts:
        role === "worker"
          ? [
              { label: "My Active Gigs", href: "/worker/gigs" },
              { label: "Pending Requests", href: "/worker/jobs", badge: pendingJobsCount },
              { label: "Contracts", href: "/worker/contracts" },
            ]
          : [
              { label: "Find Artisans", href: "/client/search" },
              { label: "Send Job Request", href: "/client/jobs/new" },
              { label: "Contracts", href: "/client/contracts" },
            ],
    },
    {
      id: "messages",
      tourId: "tour-chat",
      label: t("nav.chat") || "Chat",
      href: `/${role}/messages`,
      icon: MessageSquare,
      isActive: isMessages,
      badge: unreadCount,
      shortcuts: [
        { label: "Inbox", href: `/${role}/messages`, badge: unreadCount },
        { label: "Support Center", href: `/${role}/support` },
      ],
    },
    {
      id: "profile",
      tourId: "tour-profile",
      label: t("nav.profile") || "Profile",
      href: `/${role}/profile`,
      icon: User,
      isActive: isProfile,
      shortcuts:
        role === "worker"
          ? [
              { label: "Profile & Availability", href: "/worker/profile" },
              { label: "Earnings", href: "/worker/earnings" },
              { label: "Disputes", href: "/worker/disputes" },
              { label: "Settings", href: "/worker/profile/settings" },
            ]
          : [
              { label: "Profile", href: "/client/profile" },
              { label: "Payments", href: "/client/payments" },
              { label: "Disputes", href: "/client/disputes" },
              { label: "Settings", href: "/client/profile/settings" },
            ],
    },
  ];

  const isCompact = direction === "down" && scrollY > 72 && !shortcutState.open;

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const startLongPress = (title: string, items: TabShortcutItem[]) => {
    clearLongPress();
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      triggerHaptic("medium");
      setShortcutState({ open: true, title, items });
    }, 420);
  };

  const handleTabClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    item: (typeof navItems)[number],
  ) => {
    if (longPressTriggeredRef.current) {
      e.preventDefault();
      longPressTriggeredRef.current = false;
      return;
    }

    if (item.isActive) {
      if (typeof window !== "undefined" && window.scrollY > 40) {
        e.preventDefault();
        triggerHaptic("light");
        const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
        return;
      }
      if (pathname !== item.href) {
        e.preventDefault();
        triggerHaptic("light");
        router.push(item.href);
        return;
      }
      e.preventDefault();
      return;
    }

    triggerHaptic("selection");
    if (item.id === "messages" && unreadCount > 0) {
      setUnreadCount(0);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <TabShortcutMenu
        open={shortcutState.open}
        title={shortcutState.title}
        shortcuts={shortcutState.items}
        onClose={() => setShortcutState((prev) => ({ ...prev, open: false }))}
      />

      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-0 z-50 flex justify-center pointer-events-none select-none px-2.5 sm:px-4"
      >
        <motion.div
          initial={false}
          animate={{
            y: isCompact ? 6 : 0,
            scale: isCompact ? 0.95 : 1,
            opacity: isCompact ? 0.92 : 1,
          }}
          transition={{ duration: 0.22, ease: NAV_EASE }}
          className={cx(
            "pointer-events-auto relative w-full max-w-[400px] sm:max-w-[460px]",
            "h-[62px] px-1.5 rounded-full backdrop-blur-2xl",
            "bg-white/95 dark:bg-[#181b21]/95",
            "border border-zinc-200/90 dark:border-white/15",
            "shadow-[0_12px_32px_rgba(0,0,0,0.14)] dark:shadow-[0_18px_44px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)]",
            "flex items-center justify-between gap-0.5",
          )}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.isActive;

            return (
              <Link
                key={item.id}
                id={item.tourId}
                href={item.href}
                aria-label={
                  item.badge && item.badge > 0 ? `${item.label}, ${item.badge} pending` : item.label
                }
                aria-current={isActive ? "page" : undefined}
                onClick={(e) => handleTabClick(e, item)}
                onPointerDown={() => startLongPress(item.label, item.shortcuts)}
                onPointerUp={clearLongPress}
                onPointerMove={clearLongPress}
                onPointerCancel={clearLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  triggerHaptic("medium");
                  setShortcutState({ open: true, title: item.label, items: item.shortcuts });
                }}
                className={cx(
                  "relative flex-1 min-w-0 h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-colors duration-150 touch-manipulation select-none group",
                  isActive
                    ? "text-white dark:text-[#ecfdf5]"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100",
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId="floatingNavActivePill"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0.5 rounded-full bg-[#134e27] dark:bg-[#165c2e] border border-emerald-500/35 dark:border-[#a4fe47]/35 shadow-sm"
                  />
                )}

                <motion.div
                  whileTap={{ scale: 0.88 }}
                  animate={isActive ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                  transition={{ duration: 0.2, ease: NAV_EASE }}
                  className="relative z-10 flex items-center justify-center"
                >
                  <Icon
                    className={cx(
                      "h-[19px] w-[19px] shrink-0 transition-colors",
                      isActive
                        ? "text-[#a4fe47] stroke-[2.2]"
                        : "text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100 stroke-[1.85]",
                    )}
                  />
                  {Boolean(item.badge && item.badge > 0) && (
                    <span
                      className={cx(
                        "absolute -top-1.5 -end-2.5 min-w-[15px] h-[15px] px-1 rounded-full font-black text-[9px] flex items-center justify-center shadow-xs",
                        isActive
                          ? "bg-[#a4fe47] text-zinc-950"
                          : "bg-emerald-500 text-white",
                      )}
                    >
                      {(item.badge ?? 0) > 99 ? "99+" : item.badge}
                    </span>
                  )}
                </motion.div>

                <span
                  className={cx(
                    "relative z-10 text-[10px] leading-none font-semibold tracking-tight truncate max-w-[60px]",
                    isActive
                      ? "text-white dark:text-[#ecfdf5]"
                      : "text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100",
                  )}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </motion.div>
      </nav>
    </MotionConfig>
  );
}
