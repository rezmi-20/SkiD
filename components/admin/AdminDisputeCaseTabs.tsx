"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { useFeedback } from "@/components/ui/feedback";
import {
  FileText,
  ShieldCheck,
  Scale,
  Coins,
  MessageSquare,
  Paperclip,
  StickyNote,
  History,
  AlertTriangle,
  Lock,
  CheckCircle2,
  ExternalLink,
  ChevronRight,
  Info,
  Clock,
  Send,
  UserCheck,
  AlertCircle,
  Plus,
} from "lucide-react";

import { AdminDisputeChatPanel } from "@/components/admin/AdminDisputeChatPanel";

type LeftStudioTab = "case" | "evidence" | "chats" | "responses" | "timeline";

type FormAction = (formData: FormData) => void | Promise<void>;

type Props = {
  dispute: any;
  financialCase: any | null;
  events: any[];
  evidence: any[];
  responses: any[];
  notes: any[];
  disputeId: string;
  actionError?: string | null;
  isConflicted: boolean;
  isAssignedToCurrentAdmin: boolean;
  hasAssignedAdmin: boolean;
  isTerminal: boolean;
  canClaim: boolean;
  canDeclareConflict: boolean;
  canOperate: boolean;
  canRequest: boolean;
  canResolve: boolean;
  claim: FormAction;
  conflict: FormAction;
  requestInfo: FormAction;
  addNote: FormAction;
  resolve: FormAction;
  holdPayment: FormAction;
  proposeFinancial: FormAction;
  approveFinancial: FormAction;
  rejectFinancial: FormAction;
  executeRelease: FormAction;
  reclassify?: FormAction;
};

function formatDate(value: string | Date | null | undefined) {
  return value ? new Date(value).toLocaleString() : "Not recorded";
}

export default function AdminDisputeCaseTabs({
  dispute,
  financialCase,
  events,
  evidence,
  responses,
  notes,
  disputeId,
  actionError,
  isConflicted,
  isAssignedToCurrentAdmin,
  hasAssignedAdmin,
  isTerminal,
  canClaim,
  canDeclareConflict,
  canOperate,
  canRequest,
  canResolve,
  claim,
  conflict,
  requestInfo,
  addNote,
  resolve,
  holdPayment,
  proposeFinancial,
  approveFinancial,
  rejectFinancial,
  executeRelease,
  reclassify,
}: Props) {
  const router = useRouter();
  const { t } = useLanguage();
  const { toast } = useFeedback();
  const [activeTab, setActiveTab] = useState<LeftStudioTab>("case");
  const [localError, setLocalError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const canRequestInCurrentState =
    !isTerminal &&
    canRequest &&
    ["open", "under_review", "evidence_review", "escalated"].includes(String(dispute.status || ""));

  const handleRestAction = async (type: string, event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pendingAction) return;

    const formEl = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const formData = new FormData(formEl);

    if (type === "claim" && submitter?.value === "reassign") {
      const reason = String(formData.get("reason") || "").trim();
      if (!reason) {
        toast.error(t("adminExtra.dispTabs.reassignReasonReq"));
        return;
      }
    }

    const payload: Record<string, unknown> = { type };
    formData.forEach((val, key) => {
      payload[key] = typeof val === "string" ? val : "";
    });
    if (submitter?.name) {
      payload[submitter.name] = submitter.value;
    }

    setPendingAction(type);
    setLocalError(null);
    try {
      const res = await fetch(`/api/admin/disputes/${disputeId}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || "Unable to complete dispute action.";
        setLocalError(msg);
        toast.error(msg);
        return;
      }

      formEl.reset();
      if (data?.redirectTo) {
        router.push(data.redirectTo);
      } else {
        router.refresh();
      }
    } catch (err: any) {
      const msg = err?.message || "Network error while processing dispute action.";
      setLocalError(msg);
      toast.error(msg);
    } finally {
      setPendingAction(null);
    }
  };

  const leftTabs = [
    { id: "case", label: t("admin.disputesDetail.tab.overview"), icon: Scale },
    { id: "evidence", label: `${t("admin.disputesDetail.tab.evidence")} (${evidence.length})`, icon: Paperclip },
    { id: "chats", label: "Private Chats", icon: MessageSquare },
    { id: "responses", label: `Requests (${responses.length})`, icon: MessageSquare },
    { id: "timeline", label: `Timeline & Notes (${events.length + notes.length})`, icon: History },
  ] as const;

  const escrowAmount = Number(
    financialCase?.payment_amount || financialCase?.contract_amount || dispute.payment_amount || 0
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Evidence & Case Studio (7 or 8 cols) */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        {/* Error Alert */}
        {(localError || actionError) && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs font-semibold text-destructive flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{localError || actionError}</span>
          </div>
        )}

        {/* Studio Tabs Switcher */}
        <div className="flex items-center gap-1 bg-card p-1.5 rounded-xl border border-border shadow-xs overflow-x-auto no-scrollbar">
          {leftTabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as LeftStudioTab)}
                className={`flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  isSelected
                    ? "bg-secondary text-foreground border border-border/60 shadow-xs font-bold"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: Contract & Claims */}
        {activeTab === "case" && (
          <div className="space-y-4">
            {/* Contract & Transaction Details */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {t("adminExtra.dispTabs.contractScope")}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-secondary/30 border border-border space-y-0.5">
                  <span className="text-[11px] text-muted-foreground">{t("adminExtra.dispTabs.jobScope")}</span>
                  <p className="font-semibold text-foreground line-clamp-1">
                    {dispute.job_title || t("adminExtra.workers.generalCrafts")}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-secondary/30 border border-border space-y-0.5">
                  <span className="text-[11px] text-muted-foreground">{t("adminExtra.dispTabs.contractStanding")}</span>
                  <p className="font-semibold text-foreground">
                    {dispute.current_contract_status || t("adminExtra.dispTabs.standardStatus")}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-secondary/30 border border-border space-y-0.5">
                  <span className="text-[11px] text-muted-foreground">{t("adminExtra.dispTabs.escrowCustody")}</span>
                  <p className="font-mono font-bold text-accent">
                    ETB {escrowAmount.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Dispute Narrative Claim */}
              <div className="space-y-2 pt-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {t("adminExtra.dispTabs.initiatorClaim")}
                </span>
                <div className="rounded-xl border border-border bg-secondary/20 p-4 text-xs leading-relaxed text-foreground">
                  {dispute.description ? (
                    <p className="italic">"{dispute.description}"</p>
                  ) : (
                    <span className="text-muted-foreground italic">
                      {t("adminExtra.dispTabs.noNarrative")}
                    </span>
                  )}
                </div>
              </div>

              {/* Remedy requested */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-secondary/20 border border-border text-xs">
                <span className="text-muted-foreground">{t("adminExtra.dispTabs.requestedRemedy")}</span>
                <span className="font-semibold text-foreground capitalize">
                  {dispute.requested_resolution
                    ? dispute.requested_resolution.replaceAll("_", " ")
                    : t("adminExtra.dispTabs.mutualSettlement")}
                </span>
              </div>

              {/* Category Examination & Classification */}
              <div className="pt-3 border-t border-border/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t("adminExtra.dispTabs.classifyTitle")}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{t("adminExtra.dispTabs.opCat")}</span>
                </div>
                {reclassify && !isTerminal ? (
                  <form onSubmit={(e) => void handleRestAction("reclassify", e)} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: "work_quality", label: t("adminExtra.dispTabs.catQuality") },
                      { id: "payment_issue", label: t("adminExtra.dispTabs.catPayment") },
                      { id: "work_not_completed", label: t("adminExtra.dispTabs.catNonComp") },
                      { id: "contract_violation", label: t("adminExtra.dispTabs.catBreach") },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="submit"
                        name="category"
                        value={cat.id}
                        className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition text-center ${
                          dispute.category === cat.id
                            ? "bg-accent text-accent-foreground border-accent shadow-xs"
                            : "bg-secondary/60 text-muted-foreground border-border hover:text-foreground hover:bg-secondary"
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </form>
                ) : (
                  <span className="text-xs font-semibold text-foreground capitalize">
                    {dispute.category ? dispute.category.replaceAll("_", " ") : t("adminExtra.dispTabs.catQuality")}
                  </span>
                )}
              </div>
            </div>

            {/* Resolved Decision Banner (If Terminal) */}
            {dispute.final_decision && (
              <div className="rounded-xl border border-success/30 bg-success/10 p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-success" />
                    <h3 className="text-sm font-bold text-success">
                      {t("adminExtra.dispTabs.bindingIssued")}
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-muted-foreground">
                    {formatDate(dispute.resolved_at)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-card/60 border border-success/20">
                    <span className="text-[11px] text-muted-foreground">{t("adminExtra.dispTabs.detRuling")}</span>
                    <p className="font-bold text-foreground mt-0.5 capitalize">
                      {String(dispute.final_decision).replaceAll("_", " ")}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-card/60 border border-success/20">
                    <span className="text-[11px] text-muted-foreground">{t("adminExtra.dispTabs.decidedBy")}</span>
                    <p className="font-semibold text-foreground mt-0.5">
                      {dispute.resolved_by_admin_name || dispute.assigned_admin_name || t("adminExtra.dispTabs.mediatorFallback")}
                    </p>
                  </div>
                </div>
                {dispute.final_reason && (
                  <p className="text-xs text-muted-foreground italic bg-card/40 p-3 rounded-lg border border-success/20">
                    "{dispute.final_reason}"
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Uploaded Evidence Files */}
        {activeTab === "evidence" && (
          <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("adminExtra.dispTabs.evidenceRepo", { count: evidence.length })}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("adminExtra.dispTabs.evidenceRepoSub")}
                </p>
              </div>
            </div>

            {evidence.length === 0 ? (
              <div className="p-12 text-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
                <Paperclip className="w-8 h-8 opacity-30 mx-auto mb-2" />
                <span>{t("adminExtra.dispTabs.noEvidence")}</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {evidence.map((item: any) => (
                  <a
                    key={item.id}
                    href={`/api/disputes/${disputeId}/evidence/${item.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-secondary/30 hover:bg-secondary/70 transition text-xs group"
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <Paperclip className="w-4 h-4 text-accent shrink-0" />
                      <span className="font-semibold text-foreground truncate group-hover:text-accent">
                        {item.file_name || t("adminExtra.dispTabs.evidenceAttachment")}
                      </span>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-accent shrink-0 ml-2" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Dispatched Requests & Party Responses */}
        {activeTab === "responses" && (
          <div className="space-y-4">
            {/* Request Information Form (Active Mediators) */}
            {canRequestInCurrentState && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-3 shadow-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("adminExtra.dispTabs.dispatchInfoReq")}
                </h3>
                <form onSubmit={(e) => void handleRestAction("requestInfo", e)} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-muted-foreground">{t("adminExtra.dispTabs.recipient")}</label>
                      <select
                        name="target"
                        className="w-full mt-1 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground"
                      >
                        <option value="client">{t("common.role.client")} ({dispute.client_name || t("common.role.client")})</option>
                        <option value="worker">{t("common.role.worker")} ({dispute.worker_name || t("common.role.worker")})</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-muted-foreground">{t("adminExtra.dispTabs.deadline")}</label>
                      <input
                        name="dueAt"
                        type="date"
                        className="w-full mt-1 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-muted-foreground">{t("adminExtra.dispTabs.requiredDetail")}</label>
                      <input
                        name="instruction"
                        required
                        placeholder="..."
                        className="w-full mt-1 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-lg bg-accent text-accent-foreground hover:bg-accent/90 text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t("adminExtra.dispTabs.sendRequest")}</span>
                  </button>
                </form>
              </div>
            )}

            {/* List of responses */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {t("adminExtra.dispTabs.submissionsTitle", { count: responses.length })}
              </h3>
              {responses.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-border rounded-xl text-xs text-muted-foreground">
                  {t("adminExtra.dispTabs.noResponses")}
                </div>
              ) : (
                <div className="space-y-3">
                  {responses.map((resp: any) => (
                    <div
                      key={resp.id}
                      className="p-3.5 rounded-xl border border-border bg-secondary/20 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-foreground capitalize">
                          {t("adminExtra.dispTabs.responseRequestTitle", { target: resp.requested_from })}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-secondary border border-border text-muted-foreground">
                          {resp.status}
                        </span>
                      </div>
                      <p className="text-muted-foreground font-medium">{resp.instruction}</p>
                      {resp.response_text && (
                        <div className="bg-card p-3 rounded-lg border border-border text-foreground">
                          {resp.response_text}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: Isolated Private Chats (Client | Worker) */}
        {activeTab === "chats" && (
          <AdminDisputeChatPanel
            disputeId={disputeId}
            clientName={dispute.client_name}
            workerName={dispute.worker_name}
            isTerminal={isTerminal}
            canOperate={canOperate}
          />
        )}

        {/* TAB 4: Audit Timeline & Notes */}
        {activeTab === "timeline" && (
          <div className="space-y-4">
            {/* Append Internal Note */}
            {!isTerminal && canOperate && (
              <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("adminExtra.dispTabs.recordNoteTitle")}
                </h3>
                <form onSubmit={(e) => void handleRestAction("addNote", e)} className="space-y-3">
                  <textarea
                    name="note"
                    rows={2}
                    required
                    placeholder={t("adminExtra.dispTabs.notesPh")}
                    className="w-full rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    className="h-8 px-4 rounded-lg bg-secondary hover:bg-secondary/80 border border-border text-foreground text-xs font-semibold transition"
                  >
                    {t("adminExtra.dispTabs.saveNoteBtn")}
                  </button>
                </form>
              </div>
            )}

            {/* Notes List */}
            {notes.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-3 shadow-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("adminExtra.dispTabs.notesArchive", { count: notes.length })}
                </h3>
                <div className="space-y-2">
                  {notes.map((n: any) => (
                    <div
                      key={n.id}
                      className="p-3 rounded-xl border border-border bg-secondary/20 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-muted-foreground text-[11px]">
                        <span className="font-semibold text-foreground">
                          {n.admin_name || n.admin_employee_id || t("adminExtra.dispTabs.mediatorFallback")}
                        </span>
                        <span className="font-mono">{formatDate(n.created_at)}</span>
                      </div>
                      <p className="text-foreground">{n.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Chronological Event Timeline */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-xs">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {t("adminExtra.dispTabs.lifecycleTitle", { count: events.length })}
              </h3>
              <div className="space-y-3 max-h-96 overflow-y-auto no-scrollbar pt-1">
                {events.map((ev: any) => (
                  <div
                    key={ev.id}
                    className="relative pl-4 border-l-2 border-border space-y-1 text-xs"
                  >
                    <div className="absolute -left-[5px] top-1 w-2 h-2 rounded-full bg-accent" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-foreground uppercase tracking-wide">
                        {String(ev.event_type).replaceAll("_", " ")}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {formatDate(ev.created_at)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {t("adminExtra.dispTabs.actorLabel")} <strong className="text-foreground capitalize">{ev.actor_type}</strong>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT COLUMN: Sticky Mediation & Escrow Console (4 or 5 cols) */}
      <div className="lg:col-span-5 xl:col-span-4 space-y-4 lg:sticky lg:top-4">
        {/* Card 1: Escrow & Financial Overview */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t("adminExtra.dispTabs.escrowCustody")}
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-accent/10 text-accent border border-accent/20">
              <Coins className="w-3 h-3" />
              <span>{t("adminExtra.dispTabs.etbProtected")}</span>
            </span>
          </div>

          <div className="rounded-xl bg-secondary/30 p-4 border border-border space-y-1">
            <span className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">
              {t("adminExtra.dispTabs.disputedVal")}
            </span>
            <p className="text-2xl font-bold font-mono text-foreground">
              ETB {escrowAmount.toLocaleString()}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {t("adminExtra.dispTabs.standingLabel")} <span className="font-semibold text-foreground">{dispute.payment_status || t("adminExtra.dispTabs.standardHold")}</span>
            </p>
          </div>

          {/* Immediate Escrow Hold / Financial Proposals */}
          {!isTerminal && canOperate && canResolve && (
            <div className="space-y-3 pt-1 border-t border-border">
              <form onSubmit={(e) => void handleRestAction("holdPayment", e)} className="space-y-2">
                <input
                  name="reason"
                  required
                  minLength={10}
                  placeholder="Hold reason (min 10 chars, requires recorded evidence)"
                  className="w-full rounded-lg border border-border bg-secondary/40 px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
                />
                <button
                  type="submit"
                  className="w-full h-9 rounded-lg border border-warning/30 bg-warning/10 hover:bg-warning/20 text-warning text-xs font-semibold transition cursor-pointer"
                >
                  {t("adminExtra.dispTabs.placeHoldBtn")}
                </button>
              </form>

              {/* Financial Proposal Form */}
              <form onSubmit={(e) => void handleRestAction("proposeFinancial", e)} className="space-y-2.5 pt-2">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  {t("adminExtra.dispTabs.proposeFinTitle")}
                </span>
                <select
                  name="action"
                  className="w-full rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground"
                >
                  <option value="release_payment">{t("adminExtra.dispTabs.pay.release")}</option>
                  <option value="refund_review_required">{t("adminExtra.dispTabs.pay.refund")}</option>
                  <option value="partial_refund_review_required">{t("adminExtra.dispTabs.pay.partial")}</option>
                  <option value="payment_provider_investigation">{t("adminExtra.dispTabs.pay.investigate")}</option>
                </select>
                <input
                  name="amount"
                  type="number"
                  min="0"
                  max={escrowAmount || undefined}
                  placeholder={t("adminExtra.dispTabs.splitAmountPh")}
                  className="w-full rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground"
                />
                <textarea
                  name="reason"
                  required
                  rows={2}
                  placeholder={t("adminExtra.dispTabs.payReasonPh")}
                  className="w-full rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground"
                />
                <button
                  type="submit"
                  className="w-full h-9 rounded-lg bg-secondary hover:bg-secondary/80 border border-border text-foreground text-xs font-semibold transition"
                >
                  {t("adminExtra.dispTabs.submitFinBtn")}
                </button>
              </form>
            </div>
          )}

          {/* Financial proposals log */}
          {financialCase?.actions && financialCase.actions.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-border">
              <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                {t("adminExtra.dispTabs.finLogTitle")}
              </span>
              <div className="space-y-2">
                {financialCase.actions.map((act: any) => (
                  <div
                    key={act.id}
                    className="p-3 rounded-lg bg-secondary/20 border border-border text-xs space-y-2"
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="font-semibold text-foreground uppercase text-[10px]">
                        {String(act.action).replaceAll("_", " ")}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-secondary border border-border text-muted-foreground">
                        {act.proposal_status || "recorded"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground italic truncate">"{act.reason}"</span>
                      <span className="font-mono text-accent font-bold shrink-0">
                        {act.amount ? `ETB ${Number(act.amount).toLocaleString()}` : t("adminExtra.dispTabs.fullAmt")}
                      </span>
                    </div>

                    {act.proposal_status === "proposed" && financialCase.canApproveHighRisk && (
                      <div className="pt-2 border-t border-border/60 space-y-2">
                        <form onSubmit={(e) => void handleRestAction("approveFinancial", e)}>
                          <input type="hidden" name="actionId" value={act.id} />
                          <button
                            type="submit"
                            className="w-full h-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition cursor-pointer"
                          >
                            Approve Financial Action
                          </button>
                        </form>
                        <form onSubmit={(e) => void handleRestAction("rejectFinancial", e)} className="flex gap-1.5">
                          <input type="hidden" name="actionId" value={act.id} />
                          <input
                            name="reason"
                            required
                            minLength={10}
                            placeholder="Rejection reason..."
                            className="flex-1 min-w-0 rounded-lg border border-border bg-card px-2 py-1 text-[11px] text-foreground"
                          />
                          <button
                            type="submit"
                            className="h-8 px-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-[11px] font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </form>
                      </div>
                    )}

                    {act.proposal_status === "approved" &&
                      act.action === "release_payment" &&
                      canResolve &&
                      isAssignedToCurrentAdmin && (
                        <form onSubmit={(e) => void handleRestAction("executeRelease", e)} className="pt-2 border-t border-border/60">
                          <input type="hidden" name="actionId" value={act.id} />
                          <button
                            type="submit"
                            className="w-full h-8 rounded-lg bg-accent text-accent-foreground hover:bg-accent/90 text-[11px] font-bold transition cursor-pointer"
                          >
                            Execute Approved Release
                          </button>
                        </form>
                      )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Card 2: Mediation Rulings & Determinations */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t("adminExtra.dispTabs.rulingsTitle")}
          </h3>

          {/* Case Terminal Message */}
          {isTerminal ? (
            <div className="p-3.5 rounded-xl bg-secondary/30 border border-border text-xs space-y-1">
              <p className="font-semibold text-foreground">{t("adminExtra.dispTabs.detFinalized")}</p>
              <p className="text-muted-foreground">
                {t("adminExtra.dispTabs.finalizedSummary", { status: String(dispute.status).replaceAll("_", " ") })}
              </p>
            </div>
          ) : isConflicted ? (
            <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-xs text-destructive">
              {t("adminExtra.dispTabs.conflictNotice")}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Claim / Reassign */}
              {canClaim && (
                <form onSubmit={(e) => void handleRestAction("claim", e)} className="space-y-2">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    {t("adminExtra.dispTabs.mediatorAssign")}
                  </span>
                  <textarea
                    name="reason"
                    rows={2}
                    placeholder={t("adminExtra.dispTabs.reassignReasonPh")}
                    className="w-full rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      name="assignmentAction"
                      value="claim"
                      className="h-9 rounded-lg bg-accent text-accent-foreground hover:bg-accent/90 text-xs font-bold transition"
                    >
                      {t("adminExtra.dispTabs.claimCaseBtn")}
                    </button>
                    <button
                      name="assignmentAction"
                      value="reassign"
                      className="h-9 rounded-lg border border-border bg-card hover:bg-secondary text-foreground text-xs font-semibold transition"
                    >
                      {t("adminExtra.dispTabs.reassignBtn")}
                    </button>
                  </div>
                </form>
              )}

              {/* Final Determination Form */}
              {canResolve && isAssignedToCurrentAdmin && (
                <form onSubmit={(e) => void handleRestAction("resolve", e)} className="space-y-3 pt-2 border-t border-border">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    {t("adminExtra.dispTabs.issueRulingTitle")}
                  </span>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">{t("adminExtra.dispTabs.determination")}</label>
                    <select
                      name="decision"
                      className="w-full mt-1 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground"
                    >
                      <option value="resolved_for_client">{t("adminExtra.dispTabs.res.client")}</option>
                      <option value="resolved_for_worker">{t("adminExtra.dispTabs.res.worker")}</option>
                      <option value="resolved_by_agreement">{t("adminExtra.dispTabs.res.agreement")}</option>
                      <option value="dismissed">{t("adminExtra.dispTabs.res.dismissed")}</option>
                      <option value="escalated">{t("adminExtra.dispTabs.res.escalated")}</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">{t("adminExtra.dispTabs.postWorkflow")}</label>
                    <select
                      name="operationalOutcome"
                      required
                      className="w-full mt-1 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground"
                    >
                      <option value="">{t("adminExtra.dispTabs.selectWorkflow")}</option>
                      <option value="worker_payment_authorized">{t("adminExtra.dispTabs.wf.authorize")}</option>
                      <option value="client_no_payment_cancel">{t("adminExtra.dispTabs.wf.cancel")}</option>
                      <option value="redo_work">{t("adminExtra.dispTabs.wf.redo")}</option>
                      <option value="continue_work">{t("adminExtra.dispTabs.wf.continue")}</option>
                      <option value="restore_previous_state">Restore Pre-Dispute Job State (Dismissal)</option>
                      <option value="no_job_change">Keep Disputed Status (Escalation)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">{t("adminExtra.dispTabs.rationale")}</label>
                    <textarea
                      name="reason"
                      rows={2}
                      required
                      placeholder={t("adminExtra.dispTabs.rationalePh")}
                      className="w-full mt-1 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={pendingAction === "resolve"}
                    className="w-full h-10 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider transition active:scale-[0.98] shadow-xs disabled:opacity-50"
                  >
                    {pendingAction === "resolve" ? "Submitting Ruling..." : t("adminExtra.dispTabs.execDeterminationBtn")}
                  </button>
                </form>
              )}

              {/* Conflict of Interest */}
              {canDeclareConflict && (
                <form onSubmit={(e) => void handleRestAction("conflict", e)} className="pt-2 border-t border-border space-y-2">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    {t("adminExtra.dispTabs.recusalTitle")}
                  </span>
                  <textarea
                    name="reason"
                    rows={1}
                    required
                    placeholder={t("adminExtra.dispTabs.conflictPh")}
                    className="w-full rounded-lg border border-border bg-secondary/40 px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground"
                  />
                  <button
                    type="submit"
                    className="w-full h-8 rounded-lg border border-destructive/30 bg-destructive/10 hover:bg-destructive/20 text-destructive text-xs font-semibold transition"
                  >
                    {t("adminExtra.dispTabs.declareConflictBtn")}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
