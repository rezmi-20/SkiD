"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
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

interface MobileNavProps {
  role: "client" | "worker";
}

export default function MobileNav({ role }: MobileNavProps) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    let isMounted = true;
    const fetchUnread = async () => {
      try {
        const res = await fetch("/api/messages/unread-count");
        if (res.ok) {
          const data = await res.json();
          if (isMounted && typeof data.count === "number") {
            setUnreadCount(data.count);
          }
        }
      } catch {}
    };

    fetchUnread();
    const interval = setInterval(fetchUnread, 4000);

    const handleUpdate = () => fetchUnread();
    window.addEventListener("messages:refresh", handleUpdate);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener("messages:refresh", handleUpdate);
    };
  }, []);

  const isHome = pathname === `/${role}/dashboard`;
  const isCommunity = pathname?.startsWith(`/${role}/community`);
  const isSearch =
    pathname?.startsWith(role === "worker" ? "/worker/gigs" : "/client/search") ||
    pathname?.startsWith("/worker/jobs");
  const isMessages = pathname === `/${role}/messages`;
  const isProfile = pathname?.startsWith(`/${role}/profile`);

  // Completely hide bottom nav inside active chat threads so the message input bar is flush and unobstructed
  const isInsideActiveChat = Boolean(
    pathname && /\/(?:worker|client)\/messages\/[a-zA-Z0-9_-]+/.test(pathname)
  );

  if (isInsideActiveChat) {
    return null;
  }

  const navItems = [
    {
      id: "home",
      tourId: "tour-home",
      label: t("nav.home") || "Home",
      href: `/${role}/dashboard`,
      icon: Home,
      isActive: isHome,
    },
    {
      id: "community",
      tourId: "tour-community",
      label: t("nav.community") || "Community",
      href: `/${role}/community`,
      icon: Users,
      isActive: isCommunity,
    },
    {
      id: "search",
      tourId: role === "worker" ? "tour-gigs" : "tour-search",
      label: role === "worker" ? t("nav.mygigs") || "Gigs" : t("nav.search") || "Search",
      href: role === "worker" ? "/worker/gigs" : "/client/search",
      icon: role === "worker" ? Briefcase : Search,
      isActive: isSearch,
    },
    {
      id: "messages",
      tourId: "tour-chat",
      label: t("nav.chat") || "Chat",
      href: `/${role}/messages`,
      icon: MessageSquare,
      isActive: isMessages,
      badge: unreadCount,
    },
    {
      id: "profile",
      tourId: "tour-profile",
      label: t("nav.profile") || "Profile",
      href: `/${role}/profile`,
      icon: User,
      isActive: isProfile,
    },
  ];

  return (
    <nav className="lg:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-0 z-50 flex justify-center pointer-events-none select-none px-2.5 xs:px-3">
      <div
        className={cx(
          "pointer-events-auto relative w-full max-w-[375px] sm:max-w-[440px] md:max-w-[500px]",
          "h-[56px] xs:h-[60px] px-1.5 xs:px-2 sm:px-2.5 rounded-full backdrop-blur-2xl",
          "bg-white/95 dark:bg-[#1e2229]/95",
          "border border-zinc-200/90 dark:border-white/15",
          "shadow-[0_12px_32px_rgba(0,0,0,0.12)] dark:shadow-[0_18px_44px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)]",
          "flex items-center justify-between gap-1"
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
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              title={item.label}
              className={cx(
                "relative flex items-center justify-center rounded-full transition-colors duration-150 touch-manipulation select-none group",
                isActive
                  ? "px-3 xs:px-3.5 sm:px-4 h-10 xs:h-11 text-white"
                  : "w-10 h-10 xs:w-11 xs:h-11 sm:w-12 sm:h-11 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 active:scale-95"
              )}
            >
              {isActive && (
                <motion.div
                  layoutId="floatingNavActivePill"
                  transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-full bg-[#134e27] dark:bg-[#165c2e] border border-emerald-500/35 dark:border-[#a4fe47]/35 shadow-sm"
                />
              )}

              <div className="relative z-10 flex items-center gap-1.5 sm:gap-2">
                <Icon
                  className={cx(
                    "h-[19px] w-[19px] shrink-0 transition-colors",
                    isActive
                      ? "text-[#a4fe47] stroke-[2.2]"
                      : "text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100 stroke-[1.85]"
                  )}
                />
                {isActive && (
                  <span className="text-xs sm:text-sm font-semibold text-white dark:text-[#ecfdf5] tracking-tight whitespace-nowrap">
                    {item.label}
                  </span>
                )}
                {!isActive && Boolean(item.badge && item.badge > 0) && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-emerald-500 text-white font-black text-[8px] flex items-center justify-center shadow-xs">
                    {(item.badge ?? 0) > 99 ? "99+" : item.badge}
                  </span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
