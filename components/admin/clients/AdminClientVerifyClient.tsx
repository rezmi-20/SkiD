"use client";

import Link from "next/link";
import {
  ArrowLeft,
  User,
  ShieldAlert,
  AlertTriangle,
  Clock,
  History,
  Mail,
  Phone,
  FileQuestion,
  Bell,
  Ban,
  CheckCircle2,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import ProtectedVerificationDocumentViewer from "@/components/admin/ProtectedVerificationDocumentViewer";
import VerificationFinReveal from "@/components/admin/VerificationFinReveal";

interface Props {
  id: string;
  client: any;
  displayStatus: string;
  attempt: any;
  history: any[];
  invalidApproved: boolean;
  approvedMissing: string[];
  maskedFin: string | null;
  canRevealFin: boolean;
  canRevealDocument: boolean;
  reminderLastAt?: string | null;
  reminderCoolingDown: boolean;
  errorMessage: string | null;
  reminderSent: boolean;
  capabilities: {
    canReview: boolean;
    canSendReminder: boolean;
    canApprove: boolean;
    canReject: boolean;
    canRequestResubmission: boolean;
    canRevoke: boolean;
    canSuspendAccount: boolean;
    canReactivateAccount: boolean;
  };
  actions: {
    approveClient: () => Promise<void>;
    updateClientStatus: (formData: FormData) => Promise<void>;
    sendReminder: () => Promise<void>;
    setClientSuspension: (formData: FormData) => Promise<void>;
  };
}

export function AdminClientVerifyClient({
  id,
  client,
  displayStatus,
  attempt,
  history,
  invalidApproved,
  approvedMissing,
  maskedFin,
  canRevealFin,
  canRevealDocument,
  reminderLastAt,
  reminderCoolingDown,
  errorMessage,
  reminderSent,
  capabilities,
  actions,
}: Props) {
  const { t, dateLocale } = useLanguage();

  if (displayStatus === "not_started") {
    return (
      <div className="space-y-6 pb-24">
        {errorMessage && (
          <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
        {reminderSent && (
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{t("adminExtra.clientVerif.reminderSent")}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div className="space-y-1.5">
            <Link
              href={`/admin/clients/${id}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t("adminExtra.clientVerif.backProfile")}</span>
            </Link>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {client.full_name}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                {t("adminExtra.common.pendingKyc")}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {client.email} · +251 {client.phone || t("adminExtra.common.noPhone")}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#141E30] p-6 space-y-5 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t("adminExtra.common.pendingKyc")}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400">{t("adminExtra.clientVerif.escrowAccess")}</span>
              <p className="font-bold text-rose-600 dark:text-rose-400 mt-1">{t("adminExtra.clientVerif.blockedUntil")}</p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400">{t("adminExtra.clientVerif.lastReminder")}</span>
              <p className="font-semibold text-slate-800 dark:text-slate-200 mt-1">
                {reminderLastAt ? new Date(reminderLastAt).toLocaleDateString(dateLocale) : "—"}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400">{t("adminExtra.clientVerif.accountStanding")}</span>
              <p className={`font-semibold mt-1 ${client.is_suspended ? "text-rose-500" : "text-emerald-500"}`}>
                {client.is_suspended ? t("adminExtra.common.suspended") : t("adminExtra.common.active")}
              </p>
            </div>
          </div>

          {invalidApproved && (
            <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs font-semibold text-amber-700 dark:text-amber-300">
              {approvedMissing.join(", ")}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-black/[0.04] dark:border-white/[0.05]">
            {capabilities.canSendReminder && !client.is_suspended && (
              <form action={actions.sendReminder}>
                <button
                  type="submit"
                  disabled={reminderCoolingDown}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold disabled:opacity-40 transition"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{reminderCoolingDown ? t("adminExtra.common.reminderSentRecently") : t("adminExtra.clientVerif.sendFaydaRem")}</span>
                </button>
              </form>
            )}

            {capabilities.canSuspendAccount && !client.is_suspended && (
              <form action={actions.setClientSuspension}>
                <input type="hidden" name="suspended" value="true" />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 text-rose-600 dark:text-rose-400 text-xs font-semibold transition"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>{t("adminExtra.clientVerif.suspendAcc")}</span>
                </button>
              </form>
            )}

            {capabilities.canReactivateAccount && client.is_suspended && (
              <form action={actions.setClientSuspension}>
                <input type="hidden" name="suspended" value="false" />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{t("adminExtra.clientVerif.unsuspendAcc")}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24">
      {errorMessage && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
      {reminderSent && (
        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{t("adminExtra.clientVerif.reminderSent")}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1 pb-2">
        <div className="space-y-2">
          <Link
            href={`/admin/clients/${id}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t("adminExtra.clientVerif.backProfile")}</span>
          </Link>

          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-black/[0.08] dark:border-white/[0.1] flex items-center justify-center text-slate-700 dark:text-slate-200 font-bold text-base shadow-2xs overflow-hidden">
              {client.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={client.avatar_url}
                  alt={client.full_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                client.full_name?.charAt(0) || "C"
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {client.full_name}
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                    displayStatus === "approved"
                      ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                      : displayStatus === "pending"
                        ? "bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                        : "bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                  }`}
                >
                  {displayStatus}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <Mail className="h-3 w-3" />
                  {client.email}
                </span>
                <span className="flex items-center gap-1">
                  <Phone className="h-3 w-3" />
                  +251 {client.phone || t("adminExtra.common.noPhone")}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#141E30] border border-black/[0.06] dark:border-white/[0.08] shadow-2xs text-xs">
            <span className="text-slate-400 font-medium">{t("adminExtra.clientVerif.attemptLabel")} </span>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              #{attempt ? Number(attempt.attempt_number || attempt.attemptNumber || 1) : 1}
            </span>
          </div>
          {!capabilities.canReview && (
            <div className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-semibold">
              {t("adminExtra.common.readOnly")}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#141E30] p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  {t("adminExtra.clientVerif.docTitle")}
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-500/10 text-blue-500 border border-blue-500/20">
                KYC
              </span>
            </div>

            <div className="flex items-center gap-4 pt-1">
              <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0">
                {client.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={client.avatar_url}
                    alt={client.full_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-[10px] font-medium text-center p-1">
                    <User className="h-6 w-6 opacity-40 mb-1" />
                    <span>{t("adminExtra.clientVerif.noAvatar")}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1 text-xs">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {client.avatar_url ? t("adminExtra.clientVerif.avatarUploaded") : t("adminExtra.clientVerif.avatarMissing")}
                </p>
              </div>
            </div>
          </div>

          {client.fayda_doc_url ? (
            <ProtectedVerificationDocumentViewer
              documentUrl={`/api/clients/${client.user_id}/verification-document`}
              title={t("adminExtra.clientVerif.docTitle")}
              attemptId={attempt?.id ? String(attempt.id) : null}
              canReveal={canRevealDocument}
              revealUsed={Boolean(
                (history || []).some(
                  (event: any) =>
                    event.action === "viewed_document" && event.reason === "one-time Fayda document reveal",
                ),
              )}
            />
          ) : (
            <div className="flex flex-col items-center justify-center min-h-[460px] p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-[#141E30] text-center">
              <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-3">
                <FileQuestion className="h-8 w-8" />
              </div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {t("adminExtra.common.noDocument")}
              </h3>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 xl:col-span-4 space-y-4 lg:sticky lg:top-4">
          <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#141E30] p-4 space-y-3 shadow-2xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t("admin.sidebar.verifyQueue")}
            </h3>

            <VerificationFinReveal
              accountType="client"
              accountUserId={client.user_id}
              attemptId={attempt?.id ? String(attempt.id) : null}
              maskedFin={maskedFin}
              canReveal={canRevealFin}
            />

            <div className="pt-2 border-t border-black/[0.04] dark:border-white/[0.05] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">{t("adminExtra.clientVerif.reviewer")}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {client.reviewer_email || t("adminExtra.common.unassigned")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{t("adminExtra.clientVerif.decisionTime")}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {client.verified_at ? new Date(client.verified_at).toLocaleDateString(dateLocale) : t("adminExtra.common.pendingKyc")}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#141E30] p-4 space-y-3 shadow-2xs">
            {!capabilities.canReview ? (
              <div className="rounded-lg border border-amber-500/20 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300 font-medium">
                {t("adminExtra.supportDet.readOnlySuper")}
              </div>
            ) : displayStatus === "pending" ? (
              <div className="space-y-3">
                {capabilities.canApprove && (
                  <form action={actions.approveClient}>
                    <button
                      type="submit"
                      className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{t("adminExtra.clientVerif.approveClient")}</span>
                    </button>
                  </form>
                )}

                <form action={actions.updateClientStatus} className="space-y-2">
                  <textarea
                    name="reason"
                    rows={2}
                    placeholder={t("adminExtra.clientVerif.rejectReasonPh")}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    {capabilities.canReject && (
                      <button
                        type="submit"
                        name="status"
                        value="rejected"
                        className="h-9 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-center gap-1 transition"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>{t("adminExtra.clientVerif.reject")}</span>
                      </button>
                    )}

                    {capabilities.canRequestResubmission && (
                      <button
                        type="submit"
                        name="status"
                        value="pending"
                        className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1 transition"
                      >
                        <Clock className="h-3.5 w-3.5 text-amber-500" />
                        <span>{t("adminExtra.clientVerif.resubmit")}</span>
                      </button>
                    )}
                  </div>
                </form>
              </div>
            ) : displayStatus === "approved" ? (
              <form action={actions.updateClientStatus} className="space-y-3">
                <textarea
                  name="reason"
                  rows={2}
                  placeholder={t("adminExtra.clientVerif.revokeReasonPh")}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
                />
                <label className="flex items-start gap-2 p-2 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 cursor-pointer">
                  <input type="checkbox" name="confirmRevocation" className="mt-0.5 rounded" />
                  <span>{t("adminExtra.clientVerif.confirmRevoke")}</span>
                </label>
                {capabilities.canRevoke && (
                  <button
                    type="submit"
                    name="status"
                    value="revoked"
                    className="w-full h-9 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>{t("adminExtra.clientVerif.revokeBtn")}</span>
                  </button>
                )}
              </form>
            ) : capabilities.canSendReminder && !client.is_suspended && ["rejected", "revoked"].includes(displayStatus) ? (
              <div className="space-y-2">
                <form action={actions.sendReminder}>
                  <button
                    type="submit"
                    disabled={reminderCoolingDown}
                    className="w-full h-9 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>{reminderCoolingDown ? t("adminExtra.common.reminderSentRecently") : t("adminExtra.clientVerif.sendResubRem")}</span>
                  </button>
                </form>
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#141E30] p-4 space-y-3 shadow-2xs">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <History className="h-3.5 w-3.5 text-blue-500" />
              <span>{t("adminExtra.appealRev.auditLedger")} ({(history || []).length})</span>
            </div>

            {(history || []).length > 0 ? (
              <div className="space-y-3 max-h-56 overflow-y-auto no-scrollbar pt-1">
                {(history || []).map((event: any) => (
                  <div
                    key={event.id}
                    className="relative pl-4 border-l-2 border-slate-200 dark:border-slate-800 space-y-1 text-xs"
                  >
                    <div className="absolute -left-[5px] top-1 w-2 h-2 rounded-full bg-blue-500" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {String(event.action).replaceAll("_", " ")}
                      </span>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                        {new Date(event.created_at).toLocaleDateString(dateLocale)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      <span>{event.old_status || "—"} → </span>
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {event.new_status}
                      </span>
                    </div>
                    {event.reason && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-900/60 p-1.5 rounded">
                        "{event.reason}"
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-400 italic">{t("adminExtra.clientVerif.noHistory")}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
