"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Search,
  ExternalLink,
  Award,
  User,
  X,
  Wrench,
  CheckCircle2,
  Clock,
  MapPin,
  Mail,
  Phone,
  LayoutGrid,
  Table as TableIcon,
  ShieldCheck,
  Eye,
  Briefcase,
  Trophy,
  TrendingUp,
  Star,
  Trash2,
} from "lucide-react";
import { UnifiedBarSplineChart } from "@/components/charts/UnifiedTrendChart";
import { useLanguage } from "@/context/LanguageContext";
import FadeContent from "@/components/ui/fade-content";
import { toWorkerDisplayStatus } from "@/lib/worker-verification";
import { sendWorkerVerificationReminder } from "@/lib/worker-verification-reminders";
import { deleteUser } from "@/lib/actions/super-admin";
import { WorkerReviewDrawer, WorkerQueueItem } from "./dashboard/WorkerReviewDrawer";
import { useFeedback } from "@/components/ui/feedback";

export interface WorkerData {
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  bio: string | null;
  skills: string[] | null;
  district: string | null;
  experienceYears: number | null;
  verificationStatus?: string | null;
  isVerified: boolean;
  isSuspended?: boolean | null;
  identityComplete?: boolean | null;
  hasDocument: boolean;
  hasProfile?: boolean;
  emailVerified?: boolean;
  lastReminderAt?: string | null;
  reminderCount?: number;
  createdAt: string;
}

export interface TopPerformerArtisan {
  id: string;
  name: string;
  specialty: string;
  district: string;
  avatar_url?: string | null;
  jobs: number;
  revenue: number;
  rating: number;
  rank: number;
}

interface Props {
  initialWorkers: WorkerData[];
  topPerformers?: TopPerformerArtisan[];
  verificationCapabilities: {
    canReview: boolean;
    canApprove: boolean;
    canReject: boolean;
  };
  canDeleteAccount?: boolean;
}

export function WorkersManagementClient({
  initialWorkers,
  topPerformers = [],
  verificationCapabilities,
  canDeleteAccount = false,
}: Props) {
  const { t } = useLanguage();
  const { confirmDialog, toast } = useFeedback();
  const router = useRouter();
  const [workers, setWorkers] = useState<WorkerData[]>(initialWorkers);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [statusFilter, setStatusFilter] = useState<"all" | "approved" | "pending">("all");
  const [skillFilter, setSkillFilter] = useState<string>("all");
  const [drawerWorker, setDrawerWorker] = useState<WorkerQueueItem | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isReminderPending, startReminderTransition] = useTransition();

  useEffect(() => {
    setWorkers(initialWorkers);
  }, [initialWorkers]);

  const isReminderCoolingDown = (value?: string | null) =>
    value ? Date.now() - new Date(value).getTime() < 86_400_000 : false;

  const handleSendReminder = (workerUserId: string) => {
    startReminderTransition(async () => {
      const result = await sendWorkerVerificationReminder(workerUserId);
      if (result.success) {
        const nowIso = new Date().toISOString();
        setWorkers((prev) =>
          prev.map((w) =>
            w.userId === workerUserId
              ? { ...w, lastReminderAt: nowIso, reminderCount: (w.reminderCount || 0) + 1 }
              : w,
          ),
        );
        setDrawerWorker((prev) =>
          prev && prev.user_id === workerUserId ? { ...prev, last_reminder_at: nowIso } : prev,
        );
        toast.success(t("adminExtra.workers.kycDispatched"));
        router.refresh();
      } else {
        toast.error(result.error || "Failed to send reminder.");
      }
    });
  };

  const handleDeleteWorker = async (worker: WorkerData) => {
    const confirmed = await confirmDialog({
      title: `Delete ${worker.fullName}?`,
      description:
        "This permanently removes this worker's profile, login account, and uploaded certificates. Accounts with jobs, contracts, ratings, or messages cannot be deleted.",
      confirmLabel: "Delete Account",
      variant: "danger",
    });
    if (!confirmed) return;

    startReminderTransition(async () => {
      const result = await deleteUser(worker.userId);
      if (result.success) {
        setWorkers((prev) => prev.filter((w) => w.userId !== worker.userId));
        if (drawerWorker?.user_id === worker.userId) {
          setIsDrawerOpen(false);
          setDrawerWorker(null);
        }
        toast.success(t("adminExtra.users.deletedToast"));
        router.refresh();
      } else {
        toast.error(result.error || t("adminExtra.users.deleteFailToast"));
      }
    });
  };

  const displayStatus = (worker: WorkerData) =>
    toWorkerDisplayStatus(
      worker.verificationStatus,
      worker.isVerified,
      worker.isSuspended,
      worker.identityComplete !== false
    );

  const counts = useMemo(() => {
    return {
      all: workers.length,
      approved: workers.filter((w) => displayStatus(w) === "approved").length,
      pending: workers.filter((w) => displayStatus(w) !== "approved").length,
    };
  }, [workers]);

  // Aggregate all unique skills
  const allSkills = useMemo(() => {
    const set = new Set<string>();
    for (const w of workers) {
      if (Array.isArray(w.skills)) {
        for (const s of w.skills) {
          if (s) set.add(s);
        }
      }
    }
    return Array.from(set);
  }, [workers]);

  // Performance chart data from topPerformers
  const chartData = useMemo(() => {
    return topPerformers.map((p) => ({
      name: p.name.split(" ")[0],
      fullName: p.name,
      revenue: Math.round(p.revenue / 1000), // in thousands ETB
      jobs: p.jobs,
    }));
  }, [topPerformers]);

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    return workers.filter((w) => {
      const status = displayStatus(w);
      const matchesSearch =
        !query ||
        w.fullName.toLowerCase().includes(query) ||
        w.email.toLowerCase().includes(query) ||
        (w.phone && w.phone.includes(query)) ||
        (w.district && w.district.toLowerCase().includes(query)) ||
        (w.skills && w.skills.some((s) => s.toLowerCase().includes(query)));

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "approved" && status === "approved") ||
        (statusFilter === "pending" && status !== "approved");

      const matchesSkill =
        skillFilter === "all" ||
        (w.skills && w.skills.some((s) => s.toLowerCase() === skillFilter.toLowerCase()));

      return matchesSearch && matchesStatus && matchesSkill;
    });
  }, [workers, search, statusFilter, skillFilter]);

  const handleOpenDrawer = (w: WorkerData) => {
    setDrawerWorker({
      user_id: w.userId,
      full_name: w.fullName,
      email: w.email,
      phone: w.phone || undefined,
      skills: w.skills,
      has_document: w.hasDocument,
      verification_status: displayStatus(w),
      is_verified: w.isVerified,
      is_suspended: Boolean(w.isSuspended),
      last_reminder_at: w.lastReminderAt ?? null,
      created_at: w.createdAt,
    });
    setIsDrawerOpen(true);
  };

  return (
    <FadeContent blur duration={0.3} className="space-y-6 w-full">
      {/* 1. Flush, Unboxed Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {t("admin.workers.title")}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("admin.workers.desc")}
          </p>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1 bg-card p-1 rounded-xl border border-border shadow-xs self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === "grid"
                ? "bg-secondary text-foreground shadow-xs font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{t("admin.workers.view.grid")}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === "table"
                ? "bg-secondary text-foreground shadow-xs font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" />
            <span>{t("admin.workers.view.table")}</span>
          </button>
        </div>
      </div>

      {/* 2. Top Performing Artisans Performance Chart */}
      {topPerformers.length > 0 && (
        <UnifiedBarSplineChart
          title={t("admin.workers.chart.title")}
          subtitle={t("admin.workers.chart.desc")}
          data={chartData}
          labelKey="name"
          fullLabelKey="fullName"
          barKey="revenue"
          barLabel={t("admin.workers.chart.earnings")}
          barTheme="admin"
          lineKey="jobs"
          lineLabel={t("admin.workers.chart.completedJobs")}
          lineColor="#45BA50"
          formatBarTick={(v) => `${Math.round(v)}k`}
          formatLineTick={(v) => String(Math.round(v))}
          formatBarDetail={(v) => `ETB ${(Number(v || 0) * 1000).toLocaleString()}`}
          formatLineDetail={(v) => `${Math.round(Number(v || 0))} gigs`}
        />
      )}

      {/* 3. Search & Filter Bar (Uncontained) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("admin.workers.searchPlaceholder")}
            className="w-full h-9 pl-9 pr-8 rounded-lg bg-secondary border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent transition"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Skill / Trade Category & Status Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: t("admin.clients.filter.all"), count: counts.all },
            { id: "approved", label: t("admin.clients.filter.approved"), count: counts.approved },
            { id: "pending", label: t("admin.clients.filter.pending"), count: counts.pending },
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStatusFilter(chip.id as typeof statusFilter)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition flex items-center gap-1.5 cursor-pointer ${
                statusFilter === chip.id
                  ? "bg-accent text-accent-foreground shadow-xs font-bold"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>{chip.label}</span>
              <span className="text-[10px] font-mono opacity-80">({chip.count})</span>
            </button>
          ))}
          <span className="hidden sm:inline-block w-px h-4 bg-border mx-1" />
          <button
            type="button"
            onClick={() => setSkillFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition cursor-pointer ${
              skillFilter === "all"
                ? "bg-accent text-accent-foreground shadow-xs font-bold"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("adminExtra.common.allTradesCount", { count: counts.all })}
          </button>
          {allSkills.slice(0, 5).map((skill) => (
            <button
              key={skill}
              type="button"
              onClick={() => setSkillFilter(skill)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition cursor-pointer ${
                skillFilter === skill
                  ? "bg-accent text-accent-foreground shadow-xs font-bold"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {skill}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Artisans Presentation: 3-Column Portfolio Cards or Table */}
      {viewMode === "grid" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((worker) => {
            const status = displayStatus(worker);
            const isApproved = status === "approved";

            return (
              <div
                key={worker.userId}
                className="rounded-xl border border-border bg-card p-5 space-y-4 hover:border-accent/40 transition-all duration-200 shadow-xs flex flex-col justify-between"
              >
                <div>
                  {/* Top Bar: Avatar, Name & Status Pill */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-secondary border border-border flex items-center justify-center font-bold text-foreground text-sm shadow-xs shrink-0">
                        {worker.fullName?.charAt(0) || <User className="w-5 h-5 text-muted-foreground" />}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-foreground truncate">{worker.fullName}</h3>
                        <p className="text-xs text-muted-foreground truncate">{worker.email}</p>
                        {worker.district && (
                          <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                            <MapPin className="w-3 h-3 text-accent" />
                            <span>{worker.district}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                          isApproved
                            ? "bg-success/10 text-success border-success/20"
                            : worker.isSuspended
                            ? "bg-destructive/10 text-destructive border-destructive/20"
                            : "bg-warning/10 text-warning border-warning/20"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isApproved ? "bg-success" : worker.isSuspended ? "bg-destructive" : "bg-warning"
                          }`}
                        />
                        <span className="capitalize">{worker.isSuspended ? "Suspended" : status}</span>
                      </span>
                      {(worker.emailVerified === false || worker.hasProfile === false) && (
                        <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          {worker.emailVerified === false ? "Email Unverified" : "No Profile"}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Trade Skills Chips */}
                  <div className="mt-3.5 space-y-1.5">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground">{t("adminExtra.workers.tradeSkills")}</span>
                    <div className="flex flex-wrap gap-1">
                      {Array.isArray(worker.skills) && worker.skills.length > 0 ? (
                        worker.skills.map((skill, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-secondary text-foreground border border-border"
                          >
                            {skill}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground italic">{t("adminExtra.workers.noTradeListed")}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenDrawer(worker)}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground font-semibold border border-border transition cursor-pointer"
                    >
                      <Eye className="w-3 h-3 text-muted-foreground" />
                      <span>{t("admin.workers.quickInspect")}</span>
                    </button>

                    <Link
                      href={`/admin/workers/${worker.userId}`}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-accent/10 hover:bg-accent/20 text-accent font-semibold border border-accent/20 transition"
                    >
                      <User className="w-3 h-3" />
                      <span>{t("adminExtra.common.profile")}</span>
                    </Link>
                  </div>

                  <div className="flex items-center gap-2">
                    {verificationCapabilities.canReview && !isApproved && !worker.isSuspended && (
                      <button
                        type="button"
                        onClick={() => handleSendReminder(worker.userId)}
                        disabled={isReminderCoolingDown(worker.lastReminderAt) || isReminderPending}
                        title={
                          isReminderCoolingDown(worker.lastReminderAt)
                            ? t("adminExtra.clients.coolingTitle")
                            : t("adminExtra.clients.sendKycTitle")
                        }
                        className="p-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-40 transition"
                      >
                        <Bell className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {worker.phone && (
                      <span className="text-[11px] font-mono text-muted-foreground">
                        +251 {worker.phone}
                      </span>
                    )}

                    {canDeleteAccount && (
                      <button
                        type="button"
                        onClick={() => handleDeleteWorker(worker)}
                        disabled={isReminderPending}
                        title="Delete worker account"
                        className="p-1.5 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full py-12 text-center text-xs text-muted-foreground bg-card border border-border rounded-xl">
              No artisans found matching the current search criteria.
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase font-bold text-muted-foreground tracking-wider bg-secondary/50">
                  <th className="py-3 px-4">{t("adminExtra.queue.col.artisan")}</th>
                  <th className="py-3 px-4">{t("adminExtra.workers.col.tradeSpec")}</th>
                  <th className="py-3 px-4">{t("adminExtra.workers.col.district")}</th>
                  <th className="py-3 px-4">{t("adminExtra.workers.col.verification")}</th>
                  <th className="py-3 px-4">{t("adminExtra.clients.col.registered")}</th>
                  <th className="py-3 px-4 text-right">{t("adminExtra.verifTabs.col.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {filtered.map((worker) => {
                  const status = displayStatus(worker);
                  const isApproved = status === "approved";

                  return (
                    <tr key={worker.userId} className="hover:bg-secondary/40 transition-colors group">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-secondary flex items-center justify-center font-bold text-xs text-muted-foreground">
                            {worker.fullName?.charAt(0) || <User className="w-3.5 h-3.5" />}
                          </div>
                          <div>
                            <p className="font-semibold text-foreground text-xs">{worker.fullName}</p>
                            <p className="text-[11px] text-muted-foreground">{worker.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-xs">
                        <span className="font-medium text-foreground">
                          {Array.isArray(worker.skills) && worker.skills.length > 0
                            ? worker.skills.slice(0, 2).join(", ")
                            : t("adminExtra.workers.generalCrafts")}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-xs text-muted-foreground">
                        {worker.district || "Dire Dawa"}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                              isApproved
                                ? "bg-success/10 text-success border-success/20"
                                : worker.isSuspended
                                ? "bg-destructive/10 text-destructive border-destructive/20"
                                : "bg-warning/10 text-warning border-warning/20"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isApproved ? "bg-success" : worker.isSuspended ? "bg-destructive" : "bg-warning"
                              }`}
                            />
                            <span className="capitalize">{worker.isSuspended ? t("adminExtra.common.suspended") : status}</span>
                          </span>
                          {(worker.emailVerified === false || worker.hasProfile === false) && (
                            <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                              {worker.emailVerified === false ? "Email Unverified" : "No Profile"}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-xs text-muted-foreground font-mono">
                        {new Date(worker.createdAt).toLocaleDateString()}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenDrawer(worker)}
                            className="px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground text-xs font-medium transition flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>{t("adminExtra.common.review")}</span>
                          </button>

                          <Link
                            href={`/admin/workers/${worker.userId}`}
                            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-accent/10 hover:bg-accent/20 text-accent font-medium transition"
                          >
                            <User className="h-3 w-3" />
                            <span>{t("adminExtra.common.profile")}</span>
                          </Link>

                          {canDeleteAccount && (
                            <button
                              type="button"
                              onClick={() => handleDeleteWorker(worker)}
                              disabled={isReminderPending}
                              title="Delete worker account"
                              className="p-1.5 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-out Review Sheet Drawer */}
      <WorkerReviewDrawer
        worker={drawerWorker}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        canReview={verificationCapabilities.canReview}
        canApprove={verificationCapabilities.canApprove}
        canReject={verificationCapabilities.canReject}
        onSendReminder={handleSendReminder}
        isReminderCoolingDown={drawerWorker ? isReminderCoolingDown(drawerWorker.last_reminder_at) : false}
        isReminderPending={isReminderPending}
        onStatusChanged={() => {
          setIsDrawerOpen(false);
        }}
      />
    </FadeContent>
  );
}
