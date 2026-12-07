"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Eye,
  Clock,
  ArrowUpRight,
} from "lucide-react";
import { WorkerReviewDrawer, WorkerQueueItem } from "./WorkerReviewDrawer";
import { toggleWorkerVerification } from "@/lib/actions/admin";
import { useFeedback } from "@/components/ui/feedback";
import { useLanguage } from "@/context/LanguageContext";
import { CopyBadge } from "../ui/CopyBadge";
import { SidebarWaveBackdrop } from "../SidebarWaveBackdrop";

interface PendingFaydaQueueTableProps {
  workers: WorkerQueueItem[];
  canReview?: boolean;
  canApprove?: boolean;
  canReject?: boolean;
  selectedTrade?: string;
  onTradeChange?: (trade: string) => void;
}

function timeAgo(dateStr?: string) {
  if (!dateStr) return "Recent";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function PendingFaydaQueueTable({
  workers: initialWorkers,
  canReview = true,
  canApprove = true,
  canReject = true,
  selectedTrade: controlledTrade,
  onTradeChange,
}: PendingFaydaQueueTableProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const { toast, promptDialog } = useFeedback();
  const [workers, setWorkers] = useState<WorkerQueueItem[]>(initialWorkers);
  const [searchQuery, setSearchQuery] = useState("");
  const [internalTrade, setInternalTrade] = useState("All");
  const selectedTrade = controlledTrade ?? internalTrade;
  const setSelectedTrade = onTradeChange ?? setInternalTrade;
  const [selectedWorker, setSelectedWorker] = useState<WorkerQueueItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [isPending, startTransition] = useTransition();

  const handleQuickAction = async (userId: string, approve: boolean) => {
    let reason: string | undefined;
    if (!approve) {
      const input = await promptDialog({
        title: "Reject Worker Verification",
        placeholder: "Enter rejection reason for worker...",
        confirmLabel: "Reject",
        variant: "danger",
        required: true,
      });
      if (!input) return;
      reason = input;
    }

    startTransition(async () => {
      const result = await toggleWorkerVerification(userId, approve, reason);
      if (result.success) {
        setWorkers((prev) => prev.filter((w) => w.user_id !== userId));
        toast.success(approve ? t("adminExtra.queue.workerApproved") : t("adminExtra.queue.workerRejected"));
        router.refresh();
      } else {
        toast.error(result.error || "Action failed.");
      }
    });
  };

  const handleOpenReview = (worker: WorkerQueueItem) => {
    setSelectedWorker(worker);
    setDrawerOpen(true);
  };

  const handleStatusChanged = (userId: string) => {
    setWorkers((prev) => prev.filter((w) => w.user_id !== userId));
  };

  // Filter workers based on search and trade
  const filteredWorkers = workers.filter((worker) => {
    const nameMatch =
      (worker.full_name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (worker.phone || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (worker.email || "").toLowerCase().includes(searchQuery.toLowerCase());

    const skillsString = Array.isArray(worker.skills)
      ? worker.skills.join(" ").toLowerCase()
      : typeof worker.skills === "string"
      ? worker.skills.toLowerCase()
      : "";

    const tradeMatch =
      selectedTrade === "All" ||
      skillsString.includes(selectedTrade.toLowerCase());

    return nameMatch && tradeMatch;
  });

  useEffect(() => {
    setCursorIndex(0);
  }, [searchQuery, selectedTrade]);

  const handleQueueKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || drawerOpen || filteredWorkers.length === 0) return;

    if (e.key === "j" || e.key === "ArrowDown") {
      e.preventDefault();
      setCursorIndex((prev) => Math.min(filteredWorkers.length - 1, prev + 1));
    } else if (e.key === "k" || e.key === "ArrowUp") {
      e.preventDefault();
      setCursorIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === "Enter" && filteredWorkers[cursorIndex]) {
      e.preventDefault();
      handleOpenReview(filteredWorkers[cursorIndex]);
    }
  };

  return (
    <>
      <div
        tabIndex={0}
        onKeyDown={handleQueueKeyDown}
        className="bg-card border border-border rounded-xl p-5 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        {/* Card Header & Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-foreground">
                {t("adminExtra.faydaQueue.title")}
              </h3>
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-warning/10 text-warning tabular-nums">
                {t("adminExtra.faydaQueue.pendingCount", { count: workers.length })}
              </span>
              {selectedTrade !== "All" && (
                <button
                  type="button"
                  onClick={() => setSelectedTrade("All")}
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-accent/15 text-accent hover:bg-accent/25 transition"
                >
                  {t("adminExtra.faydaQueue.tradeChip", { trade: selectedTrade })}
                </button>
              )}
              <span className="hidden lg:inline text-[11px] text-muted-foreground font-mono">
                · J/K navigate · ↵ review
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              {t("adminExtra.faydaQueue.subtitle")}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                placeholder={t("adminExtra.queue.searchArtisanPh")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-48 sm:w-60 h-9 pl-9 pr-3 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/20 focus:border-accent transition-all duration-200"
              />
            </div>

            <Link
              href="/admin/verify"
              className="flex items-center gap-1 text-sm text-accent hover:text-accent/80 font-medium transition-colors group shrink-0"
            >
              <span>{t("adminExtra.queue.fullQueue")}</span>
              <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </div>

        {/* Unified Table Content */}
        {filteredWorkers.length === 0 ? (
          <div className="relative overflow-hidden rounded-xl border border-border/70 bg-secondary/20 py-14 flex flex-col items-center justify-center text-center px-4">
            <SidebarWaveBackdrop variant="brand" className="h-32 opacity-60 dark:opacity-35" />
            <div className="relative z-10 flex flex-col items-center">
              <div className="w-10 h-10 rounded-full bg-accent/15 border border-accent/25 text-accent flex items-center justify-center mb-3 shadow-xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-semibold text-foreground">
                {searchQuery ? t("adminExtra.queue.noneMatching") : t("adminExtra.queue.allVerified")}
              </h4>
              <p className="text-xs text-muted-foreground max-w-sm mt-1">
                {searchQuery
                  ? t("adminExtra.queue.tryDifferentSearch")
                  : t("adminExtra.queue.noPendingQueue")}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                  <th className="py-3 px-3">{t("adminExtra.queue.col.artisan")}</th>
                  <th className="py-3 px-3 hidden sm:table-cell">{t("adminExtra.queue.col.specialty")}</th>
                  <th className="py-3 px-3">{t("adminExtra.queue.col.faydaId")}</th>
                  <th className="py-3 px-3 hidden md:table-cell">{t("adminExtra.queue.col.submitted")}</th>
                  <th className="py-3 px-3 text-right">{t("adminExtra.queue.col.reviewAction")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {filteredWorkers.map((worker, index) => {
                  const skills = Array.isArray(worker.skills)
                    ? worker.skills
                    : typeof worker.skills === "string"
                    ? worker.skills.split(",")
                    : [];

                  return (
                    <tr
                      key={worker.user_id}
                      onMouseEnter={() => setCursorIndex(index)}
                      className={`transition-colors duration-150 group ${
                        index === cursorIndex ? "bg-secondary/70" : "hover:bg-secondary/50"
                      }`}
                    >
                      {/* Artisan Identity */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-secondary flex items-center justify-center text-xs font-semibold text-muted-foreground group-hover:bg-accent/10 group-hover:text-accent transition-colors duration-150 shrink-0 overflow-hidden">
                            {worker.avatar_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={worker.avatar_url}
                                alt={worker.full_name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              worker.full_name?.charAt(0) || "A"
                            )}
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => handleOpenReview(worker)}
                              className="font-medium text-foreground hover:text-accent transition text-left"
                            >
                              {worker.full_name}
                            </button>
                            <div>
                              {worker.phone ? (
                                <CopyBadge value={worker.phone} label="phone" className="-ml-1.5" />
                              ) : (
                                <p className="text-xs text-muted-foreground">{t("adminExtra.queue.noPhoneShort")}</p>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Trade Specialty */}
                      <td className="py-3 px-3 hidden sm:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {skills.slice(0, 2).map((skill, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-md bg-secondary text-foreground text-xs font-medium"
                            >
                              {skill.trim()}
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* Fayda National ID */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          {worker.has_document ? (
                            <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-warning" />
                          )}
                          <span className="font-mono text-sm text-foreground">
                            {worker.fin_last4 ? `FIN-••••-${worker.fin_last4}` : "Pending FIN"}
                          </span>
                        </div>
                      </td>

                      {/* Submitted Time */}
                      <td className="py-3 px-3 hidden md:table-cell text-muted-foreground text-xs">
                        <div className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{timeAgo(worker.created_at)}</span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenReview(worker)}
                            className="px-2.5 py-1 rounded-md bg-secondary hover:bg-secondary/80 text-foreground text-xs font-medium transition flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{canReview ? t("admin.action.review" as any) : t("admin.dashboard.viewDetails" as any)}</span>
                          </button>

                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => handleQuickAction(worker.user_id, true)}
                              disabled={isPending}
                              title={t("adminExtra.queue.quickApprove")}
                              className="p-1 rounded-md text-success hover:bg-success/10 transition"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}

                          {canReject && (
                            <button
                              type="button"
                              onClick={() => handleQuickAction(worker.user_id, false)}
                              disabled={isPending}
                              title={t("adminExtra.queue.quickReject")}
                              className="p-1 rounded-md text-destructive hover:bg-destructive/10 transition"
                            >
                              <XCircle className="w-4 h-4" />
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
        )}
      </div>

      {/* Slide-Out Review Drawer */}
      <WorkerReviewDrawer
        worker={selectedWorker}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        canReview={canReview}
        canApprove={canApprove}
        canReject={canReject}
        onStatusChanged={handleStatusChanged}
      />
    </>
  );
}
