"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Calendar,
  Plus,
  Search,
  Menu,
  User,
  Settings,
  LogOut,
  ChevronDown,
  X,
  FileText,
  ShieldCheck,
  Scale,
  Users,
  DollarSign,
  Briefcase,
  AlertTriangle,
  LifeBuoy,
  Download,
  CheckCircle2,
  Sparkles,
  ClipboardList,
} from "lucide-react";
import type { Language } from "@/lib/translations";
import type { AdminPermission, AdminRole } from "@/lib/admin-authorization";
import { useLanguage } from "@/context/LanguageContext";
import { ADMIN_TAB_SESSION_KEY } from "@/components/admin/AdminTabSessionGuard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface TopBarProps {
  adminName: string;
  adminRole: AdminRole;
  permissions?: AdminPermission[];
}

const LANGS: { code: Language; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "am", label: "አማ" },
  { code: "om", label: "OM" },
];

interface SearchResultItem {
  id: string;
  title: string;
  category: "Directory & Identity" | "Operations & Reviews" | "Governance & Settings" | "Quick Actions";
  href?: string;
  actionId?: "new_note" | "profile";
  requiredPermission?: AdminPermission;
  superAdminOnly?: boolean;
  excludeSuperAdmin?: boolean;
  keywords: string[];
}

const SEARCH_DATABASE: SearchResultItem[] = [
  { id: "dashboard", title: "Admin Overview Dashboard", category: "Operations & Reviews", href: "/admin/dashboard", keywords: ["home", "overview", "dashboard", "kpi", "metrics"] },
  { id: "verify", title: "KYC Verification Queue", category: "Directory & Identity", href: "/admin/verify", requiredPermission: "verification.read", keywords: ["veri", "verify", "kyc", "fayda", "national id", "fin", "approval"] },
  { id: "workers", title: "Workers & Skilled Artisans", category: "Directory & Identity", href: "/admin/workers", requiredPermission: "verification.read", keywords: ["work", "worker", "artisan", "plumber", "electrician", "painter", "mason"] },
  { id: "clients", title: "Employer Clients Directory", category: "Directory & Identity", href: "/admin/clients", requiredPermission: "verification.read", keywords: ["cli", "client", "employer", "customer", "hirer"] },
  { id: "photos", title: "Photo & Avatar Requests", category: "Directory & Identity", href: "/admin/worker-avatar-requests", requiredPermission: "verification.read", keywords: ["photo", "avatar", "picture", "headshot"] },
  { id: "reviews", title: "Reviews & Reputation Moderation", category: "Operations & Reviews", href: "/admin/reviews", requiredPermission: "reviews.read", keywords: ["revi", "review", "rating", "stars", "flag", "moderation"] },
  { id: "community", title: "Community & Broadcast Administration", category: "Operations & Reviews", href: "/admin/community", requiredPermission: "content.read", keywords: ["comm", "community", "post", "broadcast", "announcement", "faq"] },
  { id: "contracts", title: "Contracts Oversight Registry", category: "Operations & Reviews", href: "/admin/contracts", requiredPermission: "reports.read", keywords: ["cont", "contract", "agreement", "signature", "csv", "pdf"] },
  { id: "jobs", title: "Marketplace Jobs Oversight", category: "Operations & Reviews", href: "/admin/jobs", requiredPermission: "reports.read", keywords: ["job", "gig", "task", "post", "listing"] },
  { id: "disputes", title: "Disputes & Escalated Cases", category: "Operations & Reviews", href: "/admin/disputes", requiredPermission: "disputes.read", keywords: ["disp", "dispute", "escalated", "claim", "mediation"] },
  { id: "messages", title: "Direct User Messages Desk", category: "Operations & Reviews", href: "/admin/messages", excludeSuperAdmin: true, keywords: ["chat", "message", "messages", "inbox", "user"] },
  { id: "support", title: "User Support Tickets", category: "Operations & Reviews", href: "/admin/support", requiredPermission: "support.read", keywords: ["supp", "support", "ticket", "help", "escalation"] },
  { id: "payments", title: "Payment Cases & Logs", category: "Operations & Reviews", href: "/admin/payments", requiredPermission: "payment_cases.read", keywords: ["pay", "payment", "chapa", "cbe", "telebirr"] },
  { id: "appeals", title: "Appeals & Escalated Governance Queue", category: "Governance & Settings", href: "/admin/appeals", requiredPermission: "appeals.read", superAdminOnly: true, keywords: ["appe", "appeal", "escalated", "overturn"] },
  { id: "misconduct", title: "Admin Misconduct Reviews", category: "Governance & Settings", href: "/admin/misconduct", requiredPermission: "admin_misconduct.review", superAdminOnly: true, keywords: ["misc", "misconduct", "ethics", "violation"] },
  { id: "evidence", title: "Court Evidence Vault", category: "Governance & Settings", href: "/admin/court-evidence", superAdminOnly: true, keywords: ["court", "evidence", "legal", "vault"] },
  { id: "reports", title: "Analytics & Executive Reports", category: "Governance & Settings", href: "/admin/reports", requiredPermission: "reports.read", superAdminOnly: true, keywords: ["repo", "report", "analytics", "stats", "metrics"] },
  { id: "audit", title: "System Audit Logs", category: "Governance & Settings", href: "/admin/audit", requiredPermission: "audit.read", keywords: ["audi", "audit", "logs", "security", "activity", "csv"] },
  { id: "users", title: "Staff & Role Clearances", category: "Governance & Settings", href: "/admin/users", requiredPermission: "admin_accounts.read", superAdminOnly: true, keywords: ["user", "staff", "role", "clearance", "employee", "admin"] },
  { id: "settings", title: "Platform Settings & Governance", category: "Governance & Settings", href: "/admin/settings", superAdminOnly: true, keywords: ["sett", "settings", "governance", "rules", "policy"] },
  { id: "categories", title: "Service Categories Master Data", category: "Governance & Settings", href: "/admin/settings/categories", superAdminOnly: true, keywords: ["cat", "category", "trades", "electrician", "plumber", "painter"] },
  { id: "zones", title: "Dire Dawa Neighborhood Zones", category: "Governance & Settings", href: "/admin/settings/zones", superAdminOnly: true, keywords: ["zone", "kezira", "gende kore", "sabian", "location", "map"] },
  { id: "profile", title: "Admin Profile & Credentials", category: "Quick Actions", href: "/admin/profile", actionId: "profile", keywords: ["prof", "profile", "password", "2fa", "credentials"] },
  { id: "new-note", title: "Create Field Observation Note", category: "Quick Actions", actionId: "new_note", keywords: ["note", "observation", "report", "memo", "new"] },
];

export function TopBar({ adminName, adminRole, permissions = [] }: TopBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { language, setLanguage, t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [currentTime, setCurrentTime] = useState("");
  const [activeRange, setActiveRange] = useState("This month");

  // Search / Command Palette state
  const [searchQuery, setSearchQuery] = useState("");
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [liveSearchResults, setLiveSearchResults] = useState<Array<{
    id: string;
    title: string;
    subtitle: string;
    category: string;
    href: string;
  }>>([]);
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const commandInputRef = useRef<HTMLInputElement>(null);

  // Profile Dropdown state
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  // Report Modal state
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportTitle, setReportTitle] = useState("");
  const [reportCategory, setReportCategory] = useState("Platform Operations");
  const [reportPriority, setReportPriority] = useState("Routine");
  const [reportNotes, setReportNotes] = useState("");
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      const r = url.searchParams.get("range");
      if (r) setActiveRange(r);
    }
    setCurrentTime(
      new Date().toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      })
    );

    const handleClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setIsCommandOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, []);

  useEffect(() => {
    if (isCommandOpen) {
      setSelectedIndex(0);
      setTimeout(() => commandInputRef.current?.focus(), 20);
    } else {
      setSearchQuery("");
      setLiveSearchResults([]);
    }
  }, [isCommandOpen]);

  useEffect(() => {
    if (!isCommandOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setLiveSearchResults([]);
      setIsSearchingLive(false);
      return;
    }
    let active = true;
    setIsSearchingLive(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(trimmed)}`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (active && Array.isArray(data?.results)) {
          setLiveSearchResults(data.results);
        }
      } finally {
        if (active) setIsSearchingLive(false);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isCommandOpen, searchQuery]);

  const allowedItems = SEARCH_DATABASE.filter((item) => {
    if (item.superAdminOnly && adminRole !== "super_admin") return false;
    if (item.excludeSuperAdmin && adminRole === "super_admin") return false;
    if (item.requiredPermission && !permissions.includes(item.requiredPermission)) return false;
    return true;
  });

  const searchResults = searchQuery.trim()
    ? allowedItems.filter((item) => {
        const q = searchQuery.toLowerCase().trim();
        return (
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.keywords.some((k) => k.includes(q))
        );
      })
    : allowedItems.slice(0, 10);

  const groupedCommandResults = (["Quick Actions", "Directory & Identity", "Operations & Reviews", "Governance & Settings"] as const)
    .map((group) => ({
      group,
      items: searchResults.filter((i) => i.category === group),
    }))
    .filter((g) => g.items.length > 0);

  const liveCommandItems: SearchResultItem[] = liveSearchResults.map((r) => ({
    id: `live-${r.id}`,
    title: `${r.title} — ${r.subtitle}`,
    category: "Operations & Reviews",
    href: r.href,
    keywords: [],
  }));

  const flattenedResults = [
    ...liveCommandItems,
    ...groupedCommandResults.flatMap((g) => g.items),
  ];

  const executeCommandItem = (item: SearchResultItem) => {
    setIsCommandOpen(false);
    setSearchQuery("");
    if (item.actionId === "new_note") {
      handleOpenReportModal();
      return;
    }
    if (item.href) {
      router.push(item.href);
    }
  };

  const handleRangeSelect = (range: string) => {
    setActiveRange(range);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("range", range);
      window.history.replaceState({}, "", url.toString());
      window.dispatchEvent(new CustomEvent("admin-range-change", { detail: range }));
    }
  };

  const getPageInfo = () => {
    if (!pathname) return { title: t("admin.sidebar.overview"), category: "Platform Operations" };
    if (pathname.includes("/admin/workers")) return { title: t("admin.sidebar.workers"), category: "Artisan Operations" };
    if (pathname.includes("/admin/clients")) return { title: t("admin.sidebar.clients"), category: "Client Accounts" };
    if (pathname.includes("/admin/verify")) return { title: t("admin.sidebar.verifyQueue"), category: "Identity & Verification" };
    if (pathname.includes("/admin/worker-avatar-requests")) return { title: t("admin.sidebar.photoRequests"), category: "Identity & Verification" };
    if (pathname.includes("/admin/jobs")) return { title: t("admin.sidebar.jobs"), category: "Jobs Oversight" };
    if (pathname.includes("/admin/contracts")) return { title: t("admin.sidebar.contracts"), category: "Contracts Registry" };
    if (pathname.includes("/admin/payments")) return { title: t("admin.sidebar.payments"), category: "Escrow & Settlements" };
    if (pathname.includes("/admin/disputes")) return { title: t("admin.sidebar.disputes"), category: "Dispute Adjudication" };
    if (pathname.includes("/admin/messages")) return { title: "User Messages", category: "Direct User Communication" };
    if (pathname.includes("/admin/community")) return { title: t("admin.sidebar.community"), category: "Community Operations" };
    if (pathname.includes("/admin/reviews")) return { title: "Reviews & Ratings", category: "Reputation Moderation" };
    if (pathname.includes("/admin/support")) return { title: t("admin.sidebar.support"), category: "User Support" };
    if (pathname.includes("/admin/appeals")) return { title: t("admin.sidebar.appeals"), category: "Legal Governance" };
    if (pathname.includes("/admin/misconduct")) return { title: t("admin.sidebar.misconduct"), category: "Governance & Ethics" };
    if (pathname.includes("/admin/court-evidence")) return { title: t("admin.sidebar.courtEvidence"), category: "Legal Vault" };
    if (pathname.includes("/admin/audit")) return { title: t("admin.sidebar.audit"), category: "System Security" };
    if (pathname.includes("/admin/reports")) return { title: t("admin.sidebar.reports"), category: "System Telemetry" };
    if (pathname.includes("/admin/settings/categories")) return { title: "Service Categories", category: "Master Data" };
    if (pathname.includes("/admin/settings/zones")) return { title: "Dire Dawa Zones", category: "Master Data" };
    if (pathname.includes("/admin/settings")) return { title: t("admin.sidebar.settings"), category: "Platform Governance" };
    if (pathname.includes("/admin/users")) return { title: t("admin.sidebar.users"), category: "Access Roles" };
    if (pathname.includes("/admin/profile")) return { title: t("admin.sidebar.profile"), category: "Account Security" };
    return { title: t("admin.sidebar.overview"), category: "Platform Operations" };
  };

  const pageInfo = getPageInfo();

  const handleOpenReportModal = () => {
    setReportTitle(`Observation: ${pageInfo.title}`);
    setReportCategory(pageInfo.category);
    setReportPriority("Routine");
    setReportNotes("");
    setNoteSavedFeedback(false);
    setIsReportModalOpen(true);
  };

  const handleSaveObservationNote = () => {
    if (!reportNotes.trim()) return;

    const newNote = {
      id: `note-${Date.now()}`,
      title: reportTitle.trim() || `Observation on ${pageInfo.title}`,
      category: reportCategory,
      priority: reportPriority,
      notes: reportNotes.trim(),
      author: adminName || "Super Administrator",
      pagePath: pathname,
      createdAt: new Date().toISOString(),
    };

    try {
      const existing = JSON.parse(localStorage.getItem("direskill_admin_notes") || "[]");
      const updated = [newNote, ...existing];
      localStorage.setItem("direskill_admin_notes", JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent("admin-notes-updated", { detail: updated }));
    } catch (e) {
      console.warn("Could not save to localStorage", e);
    }

    setNoteSavedFeedback(true);
    setTimeout(() => {
      setIsReportModalOpen(false);
      setNoteSavedFeedback(false);
    }, 1200);
  };

  const handleDownloadCategoryReport = async () => {
    try {
      const payload = {
        reportTitle: reportTitle.trim() || `Field Report: ${pageInfo.title}`,
        category: reportCategory,
        period: activeRange,
        generatedAt: new Date().toISOString(),
        author: adminName || "Super Administrator",
        metrics: {
          totalClients: 12,
          totalWorkers: 8,
          verifiedWorkers: 6,
          verifiedClients: 10,
          jobsCreated: 14,
          jobsCompleted: 11,
          escrowVerified: 14,
          escrowReleased: 11,
          escrowHeld: 3,
          openDisputes: 1,
          resolvedDisputes: 4,
        },
        notes: [
          {
            title: reportTitle.trim() || `Observation on ${pageInfo.title}`,
            category: reportCategory,
            priority: reportPriority,
            notes: reportNotes.trim() || "No ad-hoc notes attached.",
            author: adminName || "Super Administrator",
            pagePath: pathname,
            createdAt: new Date().toISOString(),
          },
        ],
      };

      const res = await fetch("/api/admin/reports/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("PDF export failed");

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `direskill_${pageInfo.title.toLowerCase().replace(/[^a-z0-9]/g, "_")}_report.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to generate PDF:", err);
    }
  };

  const handleSignOut = async () => {
    try {
      window.sessionStorage.removeItem(ADMIN_TAB_SESSION_KEY);
    } catch {
      // ignore
    }
    await fetch("/api/admin/sign-out", { method: "POST", credentials: "include", cache: "no-store" });
    window.location.replace("/admin/login?logout=1");
  };

  const getInitials = (str: string) => {
    if (!str) return "AD";
    const parts = str.trim().split(" ");
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return str.slice(0, 2).toUpperCase();
  };

  return (
    <header className="sticky top-0 z-30 h-12 xl:h-14 bg-card/90 backdrop-blur-sm border-b border-border px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sm:gap-4 shrink-0 transition-colors duration-200">
      {/* ── Left: Mobile Drawer Trigger + Dynamic Page Title + Segmented Time Control ── */}
      <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("admin-sidebar:toggle"))}
          className="lg:hidden inline-flex items-center justify-center w-8.5 h-8.5 rounded-lg border border-border bg-secondary/70 text-foreground hover:bg-secondary shrink-0 cursor-pointer"
          aria-label={t("adminExtra.topbar.openNav")}
        >
          <Menu className="w-4 h-4" />
        </button>

        <h1 className="text-base sm:text-lg font-semibold tracking-tight text-foreground truncate">
          {pageInfo.title}
        </h1>

        <div className="hidden md:flex items-center bg-secondary p-0.5 rounded-lg text-xs font-medium text-muted-foreground border border-border/40">
          {[
            { id: "This month", label: t("admin.topbar.thisMonth") },
            { id: "Last month", label: t("admin.topbar.lastMonth") },
            { id: "Custom", label: t("admin.topbar.custom") },
          ].map(({ id, label }) => (
            <button
              key={id}
              onClick={() => handleRangeSelect(id)}
              className={`px-3 py-1 rounded-md transition-all duration-150 cursor-pointer ${
                activeRange === id
                  ? "bg-card text-foreground font-semibold shadow-xs"
                  : "hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Center / Right: Linear/Stripe Command Palette Trigger (⌘K) ── */}
      <div className="relative flex-1 max-w-sm hidden sm:block">
        <button
          type="button"
          onClick={() => setIsCommandOpen(true)}
          className="w-full h-8.5 px-3 rounded-lg bg-secondary/80 hover:bg-secondary border border-border text-xs text-muted-foreground hover:text-foreground flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t("admin.topbar.searchPlaceholder") || "Jump to queue, page, or action..."}</span>
          </span>
          <kbd className="hidden md:inline-flex items-center gap-0.5 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground shrink-0">
            Ctrl K
          </kbd>
        </button>
      </div>

      <Dialog open={isCommandOpen} onOpenChange={setIsCommandOpen}>
        <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden bg-popover border-border">
          <DialogTitle className="sr-only">{t("adminExtra.topbar.commandPalette")}</DialogTitle>
          <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
            <Search className="w-4 h-4 text-muted-foreground shrink-0" />
            <input
              ref={commandInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSelectedIndex((prev) =>
                    flattenedResults.length > 0 ? (prev + 1) % flattenedResults.length : 0,
                  );
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSelectedIndex((prev) =>
                    flattenedResults.length > 0
                      ? (prev - 1 + flattenedResults.length) % flattenedResults.length
                      : 0,
                  );
                } else if (e.key === "Enter" && flattenedResults[selectedIndex]) {
                  e.preventDefault();
                  executeCommandItem(flattenedResults[selectedIndex]);
                }
              }}
              placeholder={t("adminExtra.topbar.searchQueuesPh")}
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto p-2 space-y-3">
            {liveSearchResults.length > 0 && (
              <div className="space-y-1">
                <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-accent">
                  Live Platform Records
                </p>
                {liveSearchResults.map((item, idx) => {
                  const isSelected = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => {
                        setIsCommandOpen(false);
                        setSearchQuery("");
                        router.push(item.href);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs cursor-pointer ${
                        isSelected
                          ? "bg-secondary text-foreground font-semibold"
                          : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{item.title}</p>
                        <p className="truncate text-[10px] text-muted-foreground">{item.subtitle}</p>
                      </div>
                      <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                        {item.category} ↵
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {isSearchingLive && liveSearchResults.length === 0 && (
              <p className="px-2.5 py-1 text-[11px] text-muted-foreground">Searching platform records...</p>
            )}
            {groupedCommandResults.length > 0 ? (
              groupedCommandResults.map((group) => (
                <div key={group.group} className="space-y-1">
                  <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {group.group}
                  </p>
                  {group.items.map((item) => {
                    const flatIdx = flattenedResults.findIndex((x) => x.id === item.id);
                    const isSelected = flatIdx === selectedIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        onClick={() => executeCommandItem(item)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs cursor-pointer ${
                          isSelected
                            ? "bg-secondary text-foreground font-semibold"
                            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                        }`}
                      >
                        <span>{item.title}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {item.actionId === "new_note" ? t("adminExtra.topbar.actionLabel") : `${t("adminExtra.topbar.openLabel")} ↵`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-muted-foreground">
                {t("admin.topbar.noMatches") || "No matching admin pages or actions."}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border bg-secondary/40 px-3.5 py-2 text-[10px] text-muted-foreground">
            <span>↑ ↓ · ↵ · Esc</span>
            <span className="font-mono capitalize">{adminRole.replaceAll("_", " ")}</span>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Right Actions: Language, + New Report (Note Taker), Profile ── */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {mounted && (
          <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary/80 text-muted-foreground text-xs font-medium">
            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
            <span>{currentTime}</span>
          </div>
        )}

        {/* Language Switcher Segmented Control */}
        <div className="hidden xs:flex items-center bg-secondary rounded-lg p-0.5 border border-border/40">
          {LANGS.map(({ code, label }) => (
            <button
              key={code}
              onClick={() => setLanguage(code)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all duration-150 cursor-pointer ${
                language === code
                  ? "bg-card text-accent shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Compact Mobile Command Palette Button (< sm) */}
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => setIsCommandOpen(true)}
          className="sm:hidden h-8.5 w-8.5 border-border bg-card hover:bg-secondary shadow-2xs cursor-pointer shrink-0"
          aria-label={t("adminExtra.topbar.searchAria")}
        >
          <Search className="w-3.5 h-3.5" />
        </Button>

        {/* ── Contextual + New Report (Observation Note) Button ── */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleOpenReportModal}
          className="h-8.5 gap-1.5 px-2.5 sm:px-3 text-xs font-semibold border-border bg-card hover:bg-secondary shadow-2xs cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5 text-accent" />
          <span className="hidden sm:inline">{t("admin.topbar.newReport")}</span>
        </Button>

        {/* ── Profile Dropdown Button (Replaces Verification Button) ── */}
        <div ref={profileMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
            className="flex items-center gap-2 h-8.5 pl-1.5 pr-2 rounded-lg bg-secondary/80 hover:bg-secondary border border-border transition-all duration-150 group"
          >
            <div className="size-6 rounded-full bg-accent text-accent-foreground flex items-center justify-center font-bold text-[10px] shadow-xs">
              {getInitials(adminName)}
            </div>
            <span className="text-xs font-semibold text-foreground hidden md:inline truncate max-w-[90px]">
              {adminName}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-muted-foreground transition-transform duration-200 ${
                isProfileMenuOpen ? "rotate-180 text-foreground" : ""
              }`}
            />
          </button>

          {/* Profile Dropdown Menu */}
          {isProfileMenuOpen && (
            <div className="absolute right-0 top-10 w-52 bg-popover border border-border rounded-xl shadow-xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1 text-xs">
              <div className="px-2.5 py-2 border-b border-border/60 mb-1">
                <p className="font-bold text-foreground truncate">{adminName}</p>
                <p className="text-[10px] text-muted-foreground capitalize">
                  {adminRole.replaceAll("_", " ")}
                </p>
              </div>

              <div className="space-y-0.5">
                <Link
                  href="/admin/profile"
                  onClick={() => setIsProfileMenuOpen(false)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>{t("admin.sidebar.profile")}</span>
                </Link>

                <Link
                  href="/admin/settings"
                  onClick={() => setIsProfileMenuOpen(false)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>{t("admin.sidebar.settings")}</span>
                </Link>

                <div className="border-t border-border/50 my-1" />

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-destructive hover:bg-destructive/10 transition text-left cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t("admin.topbar.signOut")}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Observation Report & Note Taker Dialog ── */}
      <Dialog open={isReportModalOpen} onOpenChange={setIsReportModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="size-8 rounded-lg bg-accent/20 text-accent flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle>{t("admin.topbar.reportModal.title")}</DialogTitle>
                <DialogDescription>
                  {t("admin.topbar.reportModal.desc")} ({pageInfo.title})
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {noteSavedFeedback && (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-2 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t("admin.topbar.reportModal.saved")}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="reportHeadline">{t("admin.topbar.reportModal.headline")}</Label>
              <Input
                id="reportHeadline"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder={t("adminExtra.topbar.headlinePh")}
                className="bg-secondary border-border text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="categorySelect">{t("admin.topbar.reportModal.category")}</Label>
                <Select value={reportCategory} onValueChange={setReportCategory}>
                  <SelectTrigger className="bg-secondary border-border text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Identity & Verification">{t("adminExtra.topbar.cat.identity")}</SelectItem>
                    <SelectItem value="Artisan Operations">{t("adminExtra.topbar.cat.artisanOps")}</SelectItem>
                    <SelectItem value="Client Accounts">{t("adminExtra.topbar.cat.clientAccounts")}</SelectItem>
                    <SelectItem value="Dispute Adjudication">{t("adminExtra.topbar.cat.disputes")}</SelectItem>
                    <SelectItem value="Escrow & Settlements">{t("adminExtra.topbar.cat.escrow")}</SelectItem>
                    <SelectItem value="User Support">{t("adminExtra.topbar.cat.support")}</SelectItem>
                    <SelectItem value="Platform Governance">{t("adminExtra.topbar.cat.governance")}</SelectItem>
                    <SelectItem value="Platform Operations">{t("adminExtra.topbar.cat.ops")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prioritySelect">{t("admin.topbar.reportModal.priority")}</Label>
                <Select value={reportPriority} onValueChange={setReportPriority}>
                  <SelectTrigger className="bg-secondary border-border text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Routine">{t("adminExtra.topbar.prio.routine")}</SelectItem>
                    <SelectItem value="Flagged">{t("adminExtra.topbar.prio.flagged")}</SelectItem>
                    <SelectItem value="Urgent">{t("adminExtra.topbar.prio.urgent")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reportNotesArea">{t("admin.topbar.reportModal.notes")}</Label>
              <textarea
                id="reportNotesArea"
                rows={4}
                value={reportNotes}
                onChange={(e) => setReportNotes(e.target.value)}
                placeholder={t("admin.topbar.reportModal.notesPlaceholder")}
                className="w-full p-2.5 rounded-lg bg-secondary border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent transition resize-none font-sans"
              />
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-lg bg-secondary/50 border border-border text-[11px] text-muted-foreground">
              <span>{t("admin.topbar.reportModal.origin")}</span>
              <code className="font-mono text-accent">{pathname}</code>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadCategoryReport}
              className="gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t("admin.topbar.reportModal.downloadPdf")}</span>
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsReportModalOpen(false)}
                className="cursor-pointer"
              >
                {t("admin.topbar.reportModal.close")}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveObservationNote}
                className="bg-accent hover:bg-accent/90 text-accent-foreground text-xs font-semibold cursor-pointer"
              >
                {t("admin.topbar.reportModal.save")}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
}
