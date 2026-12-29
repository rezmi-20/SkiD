"use client";

import Link from "next/link";
import { ArrowLeft, Lock, AlertCircle, FileText, CheckCircle2, ShieldAlert, Paperclip, Sparkles, MessageSquare } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { SUPPORT_PRIORITIES, SUPPORT_RESOLUTION_TYPES } from "@/lib/support-constants";
import AdminSupportChat from "@/components/support/AdminSupportChat";

const statusBadgeStyles: Record<string, string> = {
  open: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
  assigned: "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30",
  in_progress: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  awaiting_user: "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30",
  escalated: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
  resolved: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  closed: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border-zinc-500/30",
};

const priorityStyles: Record<string, string> = {
  urgent: "bg-rose-500 text-white font-black animate-pulse shadow-sm",
  high: "bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30",
  normal: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30",
  low: "bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30",
};

interface Props {
  ticket: any;
  messages: any[];
  events: any[];
  notes: any[];
  attachments: any[];
  canOperate: boolean;
  canReadOnly: boolean;
  canDirectMessage?: boolean;
  isAssigned: boolean;
  isTerminal: boolean;
  queryError?: string;
  actions: {
    claim: (formData: FormData) => Promise<void>;
    priority: (formData: FormData) => Promise<void>;
    note: (formData: FormData) => Promise<void>;
    escalateVerification: (formData: FormData) => Promise<void>;
    escalateDispute: (formData: FormData) => Promise<void>;
    escalateSafety: (formData: FormData) => Promise<void>;
    resolve: (formData: FormData) => Promise<void>;
    close: () => Promise<void>;
  };
}

export function AdminSupportDetailClient({
  ticket,
  messages,
  events,
  notes,
  attachments,
  canOperate,
  canReadOnly,
  canDirectMessage = false,
  isAssigned,
  isTerminal,
  queryError,
  actions,
}: Props) {
  const { t, dateLocale } = useLanguage();

  const formatDate = (value: unknown) => {
    if (!value) return t("adminExtra.court.notSpecified");
    return new Date(String(value)).toLocaleTimeString(dateLocale, {
      hour: "2-digit",
      minute: "2-digit",
      month: "short",
      day: "numeric",
    });
  };

  const fullDate = (value: unknown) => {
    if (!value) return t("adminExtra.court.notSpecified");
    return new Date(String(value)).toLocaleString(dateLocale, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="w-full space-y-6 pb-24 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border/40 pb-4">
        <div>
          <Link
            href="/admin/support"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-primary transition mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t("adminExtra.supportDet.backQueue")}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-xs font-black text-primary bg-primary/10 px-2.5 py-1 rounded-lg tracking-tight">
              {ticket.reference}
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${statusBadgeStyles[ticket.status] || "bg-zinc-500/10 text-zinc-400"}`}>
              {String(ticket.status).replaceAll("_", " ")}
            </span>
            <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${priorityStyles[ticket.priority] || "bg-zinc-500/10 text-zinc-400"}`}>
              {ticket.priority}
            </span>
            <span className="text-xs text-muted-foreground font-semibold">
              {t("adminExtra.content.col.category")}: <strong className="text-foreground capitalize">{String(ticket.category).replaceAll("_", " ")}</strong>
            </span>
          </div>

          <h1 className="mt-2 text-xl sm:text-2xl font-black text-foreground tracking-tight">
            {ticket.subject}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {canDirectMessage && ticket.owner_id && (
            <Link
              href={`/admin/messages?userId=${ticket.owner_id}`}
              className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-foreground hover:bg-secondary transition"
            >
              <MessageSquare className="h-3.5 w-3.5 text-primary" />
              <span>Direct Chat</span>
            </Link>
          )}
          {canOperate && !isAssigned && !isTerminal && (
            <form action={actions.claim}>
              <input type="hidden" name="assignmentVersion" value={ticket.assignment_version} />
              <button className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-black uppercase tracking-wider text-primary-foreground hover:opacity-90 active:scale-95 shadow-md transition">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t("adminExtra.supportDet.claimNow")}</span>
              </button>
            </form>
          )}

          {canOperate && isAssigned && !isTerminal && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-muted-foreground bg-muted/60 px-3 py-1.5 rounded-xl border border-border">
                <strong className="text-foreground">{ticket.assigned_admin_name || "✓"}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {queryError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-red-500/20 bg-red-500/10 p-3.5 text-xs font-bold text-red-600 dark:text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{queryError}</span>
        </div>
      )}

      {canReadOnly && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2.5 shadow-sm">
          <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0" />
          <span>{t("adminExtra.supportDet.readOnlySuper")}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8 space-y-5">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-[#181d24] text-white flex items-center justify-center font-bold text-sm">
                  {ticket.owner_name ? ticket.owner_name.charAt(0).toUpperCase() : "U"}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-extrabold text-foreground text-sm">
                      {ticket.owner_name || ticket.owner_email}
                    </p>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-muted text-muted-foreground capitalize">
                      {ticket.owner_role}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{ticket.owner_email}</p>
                </div>
              </div>

              <div className="text-right text-xs text-muted-foreground">
                <span className="block font-semibold">{t("adminExtra.supportDet.submitted")}</span>
                <span>{fullDate(ticket.created_at)}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-medium text-foreground leading-relaxed whitespace-pre-wrap bg-muted/20 p-3.5 rounded-xl border border-border/40">
                {ticket.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              {ticket.job_title && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted/40 border border-border/60">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  <span className="text-muted-foreground font-medium">{t("adminExtra.supportDet.job")}</span>
                  <span className="font-bold text-foreground truncate max-w-[200px]">{ticket.job_title}</span>
                </div>
              )}
              {ticket.related_contract_id && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted/40 border border-border/60">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="text-muted-foreground font-medium">{t("adminExtra.supportDet.contract")}</span>
                  <span className="font-mono font-bold text-foreground truncate">{ticket.related_contract_id.slice(0, 8)}...</span>
                </div>
              )}
              {ticket.payment_status && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted/40 border border-border/60">
                  <span className="text-muted-foreground font-medium">{t("adminExtra.supportDet.payment")}</span>
                  <span className="font-bold text-foreground capitalize">{ticket.payment_status}</span>
                </div>
              )}
            </div>

            {attachments.length > 0 && (
              <div className="pt-2 border-t border-border/40">
                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground block mb-2">
                  ({attachments.length})
                </span>
                <div className="flex flex-wrap gap-2">
                  {attachments.map((item: any) => (
                    <a
                      key={item.id}
                      href={`/api/support/${ticket.id}/attachments/${item.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2 text-xs font-bold text-primary hover:bg-muted/70 transition shadow-sm"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span>{item.file_name || "Attachment"}</span>
                      <span className="text-[10px] text-muted-foreground font-normal">({item.mime_type})</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
            <AdminSupportChat
              ticketId={ticket.id}
              initialMessages={messages}
              ticketStatus={ticket.status}
              isAssigned={isAssigned}
              canOperate={canOperate}
              isTerminal={isTerminal}
              ownerName={ticket.owner_name}
              assignmentVersion={ticket.assignment_version}
              claimAction={actions.claim}
            />
          </div>
        </div>

        <div className="lg:col-span-5 xl:col-span-4 space-y-5">
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <Lock className="h-4 w-4" />
                <h2 className="text-xs font-black uppercase tracking-wider">
                  {t("admin.audit.title")}
                </h2>
              </div>
            </div>

            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {notes.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground italic rounded-xl bg-background/50 border border-amber-500/10">
                  {t("adminExtra.appealRev.noEntries")}
                </div>
              ) : (
                notes.map((item: any, i: number) => (
                  <div
                    key={`${item.admin_name}-${item.created_at}-${i}`}
                    className="rounded-xl bg-card border border-amber-500/20 p-3 text-xs space-y-1 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground">
                      <span className="text-foreground font-black">{item.admin_name}</span>
                      <span>{formatDate(item.created_at)}</span>
                    </div>
                    <p className="text-foreground whitespace-pre-wrap font-medium">{item.note}</p>
                  </div>
                ))
              )}
            </div>

            {canOperate && !isTerminal && (
              <form action={actions.note} className="space-y-2 pt-2 border-t border-amber-500/20">
                <textarea
                  name="note"
                  required
                  rows={2}
                  placeholder={t("adminExtra.supportDet.obsPh")}
                  className="w-full rounded-xl border border-border bg-card p-3 text-xs outline-none focus:border-amber-500 transition text-foreground placeholder:text-muted-foreground"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#181d24] text-white hover:bg-[#252b35] dark:bg-[#1e2329] px-4 py-2 text-xs font-black uppercase tracking-wider transition w-full shadow-sm"
                >
                  {t("common.submit")}
                </button>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  {t("adminExtra.supportDet.privacyNotice")}
                </p>
              </form>
            )}
          </div>

          {canOperate && !isTerminal && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-5">
              <form action={actions.priority} className="space-y-2.5 bg-muted/20 p-3.5 rounded-xl border border-border/40">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {t("admin.support.table.priority")}
                  </label>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${priorityStyles[ticket.priority]}`}>
                    {ticket.priority}
                  </span>
                </div>
                <div className="flex gap-2">
                  <select
                    name="priority"
                    defaultValue={ticket.priority}
                    className="rounded-xl border border-border bg-card p-2.5 text-xs font-bold text-foreground flex-grow outline-none focus:border-primary"
                  >
                    {SUPPORT_PRIORITIES.map((val) => (
                      <option key={val} value={val}>
                        {val.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <button className="rounded-xl bg-[#181d24] text-white dark:bg-[#1e2329] px-4 py-2 text-xs font-black uppercase hover:opacity-90 transition">
                    {t("common.save")}
                  </button>
                </div>
                <input
                  type="text"
                  name="reason"
                  required
                  placeholder={t("adminExtra.supportDet.prioReasonPh")}
                  className="w-full rounded-xl border border-border bg-card p-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
                />
              </form>

              <form action={actions.resolve} className="space-y-2.5 bg-emerald-500/5 p-3.5 rounded-xl border border-emerald-500/20">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <label className="text-[10px] font-black uppercase tracking-wider">
                    {t("adminExtra.govReports.resolvedTickets")}
                  </label>
                </div>
                <select
                  name="resolutionType"
                  className="w-full rounded-xl border border-border bg-card p-2.5 text-xs font-bold text-foreground outline-none focus:border-emerald-500"
                >
                  {SUPPORT_RESOLUTION_TYPES.map((val) => (
                    <option key={val} value={val}>
                      {val.replaceAll("_", " ").toUpperCase()}
                    </option>
                  ))}
                </select>
                <textarea
                  name="summary"
                  required
                  rows={2}
                  placeholder={t("adminExtra.supportDet.resSummaryPh")}
                  className="w-full rounded-xl border border-border bg-card p-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-emerald-700 transition shadow-sm"
                >
                  {t("adminExtra.common.confirm")}
                </button>
              </form>

              <details className="rounded-xl border border-border/60 bg-muted/10 p-3 text-xs group">
                <summary className="font-bold text-primary cursor-pointer select-none flex items-center justify-between">
                  <span>{t("adminExtra.supportDet.escalateDept")}</span>
                  <span className="group-open:rotate-180 transition-transform text-muted-foreground">▼</span>
                </summary>

                <div className="space-y-3 mt-3 pt-3 border-t border-border/40">
                  <form action={actions.escalateVerification} className="space-y-1.5 p-2 rounded-lg bg-card border border-border">
                    <span className="font-bold text-[10px] uppercase text-muted-foreground block">{t("adminExtra.supportDet.verifDept")}</span>
                    <input name="reason" required placeholder={t("adminExtra.supportDet.verifReasonPh")} className="w-full rounded-lg border border-border bg-muted/20 p-2 text-xs" />
                    <button className="rounded-lg bg-muted hover:bg-muted/80 text-foreground py-1.5 text-[10px] font-black uppercase w-full">
                      {t("adminExtra.supportDet.escalateVerif")}
                    </button>
                  </form>

                  <form action={actions.escalateDispute} className="space-y-1.5 p-2 rounded-lg bg-card border border-border">
                    <span className="font-bold text-[10px] uppercase text-muted-foreground block">{t("adminExtra.supportDet.disputeDept")}</span>
                    <input name="reason" required placeholder={t("adminExtra.supportDet.disputeReasonPh")} className="w-full rounded-lg border border-border bg-muted/20 p-2 text-xs" />
                    <button className="rounded-lg bg-muted hover:bg-muted/80 text-foreground py-1.5 text-[10px] font-black uppercase w-full">
                      {t("adminExtra.supportDet.escalateDispute")}
                    </button>
                  </form>

                  <form action={actions.escalateSafety} className="space-y-1.5 p-2 rounded-lg bg-card border border-border">
                    <span className="font-bold text-[10px] uppercase text-muted-foreground block">{t("adminExtra.supportDet.safetyDept")}</span>
                    <input name="reason" required placeholder={t("adminExtra.supportDet.safetyReasonPh")} className="w-full rounded-lg border border-border bg-muted/20 p-2 text-xs" />
                    <button className="rounded-lg bg-muted hover:bg-muted/80 text-foreground py-1.5 text-[10px] font-black uppercase w-full">
                      {t("adminExtra.supportDet.escalateSafety")}
                    </button>
                  </form>
                </div>
              </details>
            </div>
          )}

          {canOperate && ticket.status === "resolved" && (
            <form action={actions.close} className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5 space-y-2 shadow-sm">
              <button
                type="submit"
                className="w-full rounded-xl border border-red-500/30 bg-red-500/10 py-2.5 text-xs font-black uppercase tracking-wider text-red-600 hover:bg-red-500/20 transition"
              >
                {t("common.close")}
              </button>
            </form>
          )}

          <details className="group rounded-2xl border border-border bg-card p-4 shadow-sm">
            <summary className="flex cursor-pointer items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground select-none">
              <span>{t("adminExtra.appealRev.auditLedger")} ({events.length})</span>
              <span className="text-primary group-open:rotate-180 transition-transform">▼</span>
            </summary>
            <div className="mt-3 space-y-2 pt-2 border-t border-border/40 max-h-56 overflow-y-auto">
              {events.map((event: any, i: number) => (
                <div key={`${event.event_type}-${event.created_at}-${i}`} className="flex items-center justify-between text-xs py-1 border-b border-border/20 last:border-none">
                  <div>
                    <span className="font-bold text-foreground">{String(event.event_type).replaceAll("_", " ").toUpperCase()}</span>
                    <span className="text-[10px] text-muted-foreground ml-1.5">{event.actor_type}</span>
                  </div>
                  <span className="text-[10px] text-muted-foreground font-medium">{formatDate(event.created_at)}</span>
                </div>
              ))}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
