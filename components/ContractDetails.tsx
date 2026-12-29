"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  acceptContractTerms,
  finalizeContractDraft,
  rejectContractTerms,
  saveContractDraft,
  signContract,
  type CounterTermsInput,
} from "@/lib/actions/contracts";
import {
  confirmJobCompletion,
  rejectJobCompletion,
  shareJobMeetingLocation,
  revokeJobMeetingLocation,
  startJob,
  completeJob,
} from "@/lib/actions/jobs";
import { verifyContractIntegrity, type IntegrityVerificationResult } from "@/lib/actions/contract-integrity";
import PinVerificationModal from "@/components/shell/PinVerificationModal";
import StatusBadge from "@/components/shell/StatusBadge";
import {
  RiFileTextLine,
  RiCoinsLine,
  RiCalendarLine,
  RiMapPin2Line,
  RiShieldCheckFill,
  RiCheckDoubleLine,
  RiCheckboxCircleFill,
  RiTimeLine,
  RiAlertLine,
  RiDownloadLine,
  RiArrowLeftLine,
  RiLockLine,
  RiEditLine,
  RiBriefcaseLine,
  RiFlashlightFill,
  RiPhoneLine,
  RiArrowRightUpLine,
  RiArrowLeftRightLine,
  RiCloseCircleLine,
  RiFileShieldLine,
  RiSave3Line,
  RiFileCopyLine,
  RiCheckLine,
  RiBankCardLine,
  RiStarFill,
} from "@remixicon/react";
import { useLanguage } from "@/context/LanguageContext";
import { useFeedback } from "@/components/ui/feedback";
import dynamic from "next/dynamic";
import { cx } from "@/utils/cx";
import AiAssistPanel from "@/components/ai/AiAssistPanel";
import { sanitizePositiveDecimalInput } from "@/lib/input-validation";
import { ContractTermsLink } from "@/components/legal/ContractTermsModal";

const JobSiteMap = dynamic(() => import("@/components/contract/JobSiteMap"), {
  ssr: false,
  loading: () => (
    <div className="h-48 w-full rounded-2xl bg-slate-100 dark:bg-zinc-800/60 animate-pulse flex items-center justify-center text-xs font-semibold text-slate-400">
      ...
    </div>
  ),
});

interface Props {
  contract: any;
  userId: string;
  initialHashQuery?: string | null;
}

function formatDate(value: string | Date | null | undefined, pendingLabel = "Pending", locale?: string) {
  if (!value) return pendingLabel;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return pendingLabel;
  return date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTime(value: string | Date | null | undefined, pendingLabel = "Pending", locale?: string) {
  if (!value) return pendingLabel;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return pendingLabel;
  return date.toLocaleString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMoney(value: number | string | null | undefined) {
  const amount = Number(value || 0);
  return `${amount.toLocaleString()} ETB`;
}

function formatDateTimeInput(value: string | Date | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  const localDate = new Date(date.getTime() - offset);
  return localDate.toISOString().slice(0, 19);
}

interface ParsedRejection {
  reason: string;
  counterBudget?: number | null;
  counterDate?: string | null;
  counterNotes?: string | null;
}

function parseRejectionReason(raw: string | null | undefined): ParsedRejection | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return {
        reason: parsed.reason || "",
        counterBudget: typeof parsed.counterBudget === "number" ? parsed.counterBudget : null,
        counterDate: parsed.counterDate || null,
        counterNotes: parsed.counterNotes || null,
      };
    }
  } catch {
    // Plain string fallback
  }
  return { reason: raw };
}

function SignatureRow({ label, name, signedAt }: { label: string; name: string | null; signedAt?: string | Date | null }) {
  const { t, dateLocale } = useLanguage();
  const signed = !!signedAt;

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-800/40 p-3.5 transition-all">
      <div className="min-w-0">
        <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">{label}</p>
        <p className="mt-0.5 truncate text-xs sm:text-sm font-bold text-slate-900 dark:text-white">{name || t("contract.detail.notAssigned")}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <div className="text-end">
          <span
            className={cx(
              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider",
              signed
                ? "bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] border border-emerald-500/30 dark:border-[#45BA50]/30"
                : "bg-amber-500/10 text-amber-500 border border-amber-500/20"
            )}
          >
            {signed ? (
              <>
                <RiCheckboxCircleFill className="w-3 h-3 text-emerald-600 dark:text-[#a4fe47]" />
                <span>{t("contract.detail.signed")}</span>
              </>
            ) : (
              <>
                <RiTimeLine className="w-3 h-3 text-amber-500" />
                <span>{t("contract.detail.pending")}</span>
              </>
            )}
          </span>
          {signed && (
            <p className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5">{formatDateTime(signedAt, t("contract.detail.pending"), dateLocale)}</p>
          )}
        </div>
      </div>
    </div>
  );
}

function VerificationStatusRow({ label, verified, maskedFin }: { label: string; verified: boolean; maskedFin?: string | null }) {
  const { t } = useLanguage();
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-800/40 p-3">
      <div>
        <span className="text-xs font-bold text-slate-900 dark:text-white">{label}</span>
        <p className="mt-0.5 font-mono text-[10px] text-slate-400 dark:text-zinc-500">
          FIN: {maskedFin || t("contract.detail.notLinked")}
        </p>
      </div>
      <span
        className={cx(
          "inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full",
          verified && maskedFin
            ? "bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] border border-emerald-500/30 dark:border-[#45BA50]/30"
            : "bg-rose-500/10 text-rose-500 border border-rose-500/20"
        )}
      >
        {verified && maskedFin ? (
          <>
            <RiShieldCheckFill className="w-3 h-3 text-emerald-600 dark:text-[#a4fe47]" />
            <span>{t("contract.detail.faydaVerified")}</span>
          </>
        ) : (
          <>
            <RiAlertLine className="w-3 h-3 text-rose-500" />
            <span>{t("contract.detail.unverified")}</span>
          </>
        )}
      </span>
    </div>
  );
}

function DocumentEvidenceCard({
  contractId,
  viewerRole,
  pdfUrl,
  documentHash,
  qrCodeDataUrl,
  activatedAt,
  initialHashQuery,
}: {
  contractId: string;
  viewerRole: "client" | "worker";
  pdfUrl?: string | null;
  documentHash?: string | null;
  qrCodeDataUrl?: string | null;
  activatedAt?: string | Date | null;
  initialHashQuery?: string | null;
}) {
  const { t, dateLocale, language } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [hashInput, setHashInput] = useState(initialHashQuery || "");
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<IntegrityVerificationResult | null>(null);

  const runVerify = async (submitted?: string) => {
    if (!contractId || String(contractId).startsWith("demo")) return;
    setVerifying(true);
    try {
      const res = await verifyContractIntegrity({
        contractIdOrHash: contractId,
        submittedHash: (submitted ?? hashInput).trim() || documentHash || undefined,
        rolePerspective: viewerRole,
      });
      setVerifyResult(res);
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (initialHashQuery && contractId && !String(contractId).startsWith("demo")) {
      runVerify(initialHashQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHashQuery, contractId]);

  if (!pdfUrl && !documentHash && !qrCodeDataUrl) return null;

  const copyHash = () => {
    if (!documentHash) return;
    navigator.clipboard.writeText(documentHash);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 p-5 shadow-xs space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] border border-emerald-500/30 dark:border-[#45BA50]/30">
          <RiShieldCheckFill className="h-5 w-5 text-emerald-600 dark:text-[#a4fe47]" />
        </div>
        <div className="min-w-0">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-[#a4fe47]">{t("contract.detail.cryptoBadge")}</span>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{t("contract.detail.legalRecord")}</h3>
          <p className="text-[11px] text-slate-400 dark:text-zinc-500">
            {t("contract.detail.activated", { date: formatDateTime(activatedAt, t("contract.detail.pending"), dateLocale) })}
          </p>
        </div>
      </div>

      {qrCodeDataUrl && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-800/40 p-4">
          <img src={qrCodeDataUrl} alt={t("contract.detail.qrAlt")} className="h-28 w-28 rounded-xl shadow-xs" />
          <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 mt-2">{t("contract.detail.scanVerify")}</span>
        </div>
      )}

      {documentHash && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-800/40 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">{t("contract.detail.shaHash")}</p>
            <button
              onClick={copyHash}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#45BA50] hover:underline cursor-pointer"
            >
              {copied ? <RiCheckLine className="w-3 h-3 text-emerald-600 dark:text-[#a4fe47]" /> : <RiFileCopyLine className="w-3 h-3" />}
              <span>{copied ? t("contract.detail.copied") : t("contract.detail.copy")}</span>
            </button>
          </div>
          <p className="break-all font-mono text-[10px] text-slate-600 dark:text-zinc-300 leading-tight bg-white dark:bg-zinc-900 p-2 rounded-xl border border-slate-200/60 dark:border-zinc-700/60 select-all">
            {documentHash}
          </p>
        </div>
      )}

      {pdfUrl && (
        <a
          href={`${pdfUrl}${pdfUrl.includes("?") ? "&" : "?"}lang=${encodeURIComponent(language)}`}
          className="inline-flex min-h-[44px] py-2.5 px-4 h-auto w-full items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-xs sm:text-sm font-bold shadow-[0_2px_10px_rgba(69,186,80,0.3)] transition active:scale-[0.98] text-center cursor-pointer"
        >
          <RiDownloadLine className="h-4 w-4" />
          <span>{t("contract.detail.downloadPdf")}</span>
        </a>
      )}

      {/* Cryptographic SHA-256 Seal Verification */}
      {documentHash && !String(contractId).startsWith("demo") && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-800/40 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Verify Contract Hash Integrity
            </span>
            <span className="text-[10px] font-bold uppercase text-[#45BA50]">
              {viewerRole} view
            </span>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={hashInput}
              onChange={(e) => setHashInput(e.target.value)}
              placeholder="Optional: paste SHA-256 hash to compare..."
              className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-[11px] font-mono text-slate-900 dark:text-white outline-none focus:border-[#45BA50]"
            />
            <button
              type="button"
              onClick={() => runVerify()}
              disabled={verifying}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-[11px] font-bold text-white dark:text-slate-900 hover:opacity-90 transition cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RiShieldCheckFill className="w-3.5 h-3.5 text-[#45BA50]" />
              <span>{verifying ? "Checking..." : "Verify SHA-256"}</span>
            </button>
          </div>

          {verifyResult && (
            <div
              className={cx(
                "rounded-xl border p-3 text-[11px] space-y-1",
                !verifyResult.success || verifyResult.integrityStatus === "HASH_MISMATCH"
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                  : verifyResult.integrityStatus === "VERIFIED_INTACT"
                  ? "border-[#45BA50]/35 bg-emerald-500/10 text-emerald-700 dark:text-[#a4fe47]"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
              )}
            >
              {!verifyResult.success ? (
                <p className="font-semibold">{verifyResult.error}</p>
              ) : (
                <>
                  <p className="font-black uppercase tracking-wider text-[10px]">
                    {verifyResult.integrityStatus.replaceAll("_", " ")} · {verifyResult.roleView.viewerLabel}
                  </p>
                  <p className="leading-relaxed">{verifyResult.summaryMessage}</p>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function DraftField({
  label,
  value,
  readOnly,
  onChange,
  multiline = false,
  type = "text",
  placeholder,
  helperText,
  icon: Icon,
  unitBadge,
  required = false,
  min,
}: {
  label: string;
  value: string;
  readOnly: boolean;
  onChange: (value: string) => void;
  multiline?: boolean;
  type?: "text" | "number" | "date" | "datetime-local";
  placeholder?: string;
  helperText?: string;
  icon?: React.ComponentType<{ className?: string }>;
  unitBadge?: string;
  required?: boolean;
  min?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-zinc-300">
          {Icon && <Icon className="h-3.5 w-3.5 text-[#45BA50]" />}
          <span>{label}</span>
          {required && !readOnly && <span className="text-rose-500">*</span>}
        </label>
        {readOnly && (
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
            Locked
          </span>
        )}
      </div>

      {readOnly ? (
        <div className="min-h-[44px] rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/40 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-zinc-100 transition">
          {value ? (
            <span className={multiline ? "whitespace-pre-wrap leading-relaxed font-normal" : ""}>
              {type === "datetime-local" ? formatDateTime(value) : value}{" "}
              {unitBadge && <span className="font-bold text-[#45BA50] ml-1">{unitBadge}</span>}
            </span>
          ) : (
            <span className="italic text-slate-400 dark:text-zinc-500 font-normal">—</span>
          )}
        </div>
      ) : multiline ? (
        <textarea
          rows={3}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="w-full resize-y rounded-2xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 px-3.5 py-2.5 text-xs sm:text-sm font-medium leading-relaxed text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition focus:border-[#45BA50] focus:ring-2 focus:ring-[#45BA50]/20"
        />
      ) : (
        <div className="relative">
          <input
            type={type === "number" ? "text" : type}
            inputMode={type === "number" ? "decimal" : undefined}
            step={type === "datetime-local" ? "1" : undefined}
            value={value}
            min={min}
            onChange={(event) =>
              onChange(type === "number" ? sanitizePositiveDecimalInput(event.target.value) : event.target.value)
            }
            placeholder={placeholder}
            className={cx(
              "w-full rounded-2xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 py-2.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-600 outline-none transition focus:border-[#45BA50] focus:ring-2 focus:ring-[#45BA50]/20 [color-scheme:light] dark:[color-scheme:dark]",
              unitBadge ? "pl-3.5 pr-16 text-base font-bold" : "px-3.5"
            )}
          />
          {unitBadge && (
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
              <span className="rounded-xl border border-emerald-500/30 dark:border-[#45BA50]/30 bg-emerald-500/15 dark:bg-[#134e27]/35 px-2.5 py-0.5 text-xs font-black text-emerald-700 dark:text-[#a4fe47]">
                {unitBadge}
              </span>
            </div>
          )}
        </div>
      )}

      {helperText && !readOnly && (
        <p className="text-[10px] text-slate-400 dark:text-zinc-500 pl-1 leading-normal">
          {helperText}
        </p>
      )}
    </div>
  );
}

/* ── Charles UX Named Animation Tokens ───────────────────────────────── */
const CONTRACT_MOTION_EASE = [0.32, 0.72, 0, 1] as const;
const CONTRACT_MOTION_TIMING = { enterSec: 0.22, exitSec: 0.16 } as const;

type GuidedStepIndex = 0 | 1 | 2 | 3 | 4;

const GUIDED_STEPS_I18N: Record<
  "en" | "am" | "om",
  readonly { index: GuidedStepIndex; label: string; hint: string }[]
> = {
  en: [
    { index: 0, label: "Draft Terms", hint: "Scope, pay & timeline" },
    { index: 1, label: "Review & Lock", hint: "Agree & finalize" },
    { index: 2, label: "Sign with PIN", hint: "Digital signatures" },
    { index: 3, label: "Work & Verify", hint: "On-site & completion" },
    { index: 4, label: "Payout & Record", hint: "Payment, rating & PDF" },
  ],
  am: [
    { index: 0, label: "የውል ረቂቅ", hint: "ወሰን፣ ክፍያ እና ጊዜ" },
    { index: 1, label: "ክለሳ እና ማጽደቅ", hint: "ስምምነት እና ማሰር" },
    { index: 2, label: "በPIN መፈረም", hint: "ዲጂታል ፊርማዎች" },
    { index: 3, label: "ስራ እና ማረጋገጫ", hint: "ክንውን እና ርክክብ" },
    { index: 4, label: "ክፍያ እና ሰነድ", hint: "ቻፓ ክፍያ፣ ግምገማ እና PDF" },
  ],
  om: [
    { index: 0, label: "Wixinee Waliigaltee", hint: "Daangaa, kaffaltii fi yeroo" },
    { index: 1, label: "Gamaaggama fi Cufuu", hint: "Waliigaluu fi xumuruu" },
    { index: 2, label: "PINn Mallatteessuu", hint: "Mallattoo dijitaalaa" },
    { index: 3, label: "Hojii fi Mirkaneessa", hint: "Raawwii fi xumura" },
    { index: 4, label: "Kaffaltii fi Galmee", hint: "Chapa, madaallii fi PDF" },
  ],
};

function getWorkflowStepIndex(
  status: string,
  termsStatus: string,
  jobStatus: string,
  hasClientSigned: boolean,
  hasWorkerSigned: boolean,
): GuidedStepIndex {
  const jStatus = String(jobStatus || "").toLowerCase();
  if (["completed", "payment_pending", "paid", "closed"].includes(jStatus)) return 4;
  if (status === "ACTIVE" || status === "FULLY_SIGNED" || (hasClientSigned && hasWorkerSigned)) return 3;
  if (status === "READY_FOR_SIGNATURE" || status === "CLIENT_SIGNED" || status === "WORKER_SIGNED") return 2;
  if (status === "DRAFT" && (termsStatus === "submitted" || termsStatus === "accepted")) return 1;
  return 0;
}

function ContractWorkflowStepper({
  currentStep,
  activeStep,
  onSelectStep,
  viewMode,
  onToggleViewMode,
}: {
  currentStep: GuidedStepIndex;
  activeStep: GuidedStepIndex;
  onSelectStep: (step: GuidedStepIndex) => void;
  viewMode: "guided" | "dossier";
  onToggleViewMode: (mode: "guided" | "dossier") => void;
}) {
  const { language } = useLanguage();
  const steps = GUIDED_STEPS_I18N[language === "am" || language === "om" ? language : "en"];
  const progressRatio = (currentStep + 1) / steps.length;

  return (
    <section className="rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 p-4 sm:p-5 shadow-xs space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
            {language === "am"
              ? `ደረጃ ${activeStep + 1} ከ ${steps.length}`
              : language === "om"
              ? `Tarkaanfii ${activeStep + 1} / ${steps.length}`
              : `Step ${activeStep + 1} of ${steps.length}`}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#45BA50]/12 text-[#33933d] dark:text-[#a4fe47]">
            {steps[currentStep].label}
          </span>
        </div>

        <div className="inline-flex rounded-full bg-slate-100 dark:bg-zinc-800 p-1 border border-slate-200/70 dark:border-zinc-700/70">
          <button
            type="button"
            onClick={() => onToggleViewMode("guided")}
            className={cx(
              "px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer",
              viewMode === "guided"
                ? "bg-white dark:bg-zinc-900 text-slate-900 dark:text-white shadow-2xs"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200",
            )}
          >
            {language === "am" ? "በደረጃ" : language === "om" ? "Tarkaanfii" : "Step-by-Step"}
          </button>
          <button
            type="button"
            onClick={() => onToggleViewMode("dossier")}
            className={cx(
              "px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer",
              viewMode === "dossier"
                ? "bg-white dark:bg-zinc-900 text-slate-900 dark:text-white shadow-2xs"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200",
            )}
          >
            {language === "am" ? "ሙሉ ውል" : language === "om" ? "Waliigaltee Guutuu" : "Full Contract"}
          </button>
        </div>
      </div>

      {/* Goal-gradient horizontal progress bar (transform scaleX only, never width) */}
      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
        <motion.div
          className="h-full w-full origin-left bg-[#45BA50] rounded-full"
          initial={false}
          animate={{ scaleX: progressRatio }}
          transition={{ duration: 0.3, ease: [0.77, 0, 0.175, 1] }}
        />
      </div>

      <div className="overflow-x-auto no-scrollbar">
        <ol className="flex min-w-[560px] items-center gap-1.5">
          {steps.map((step, index) => {
            const isComplete = index < currentStep;
            const isCurrentLive = index === currentStep;
            const isViewing = viewMode === "guided" && index === activeStep;
            const isLockedFuture = index > currentStep;

            return (
              <li key={step.label} className="flex flex-1 items-center">
                <button
                  type="button"
                  onClick={() => {
                    onToggleViewMode("guided");
                    onSelectStep(step.index);
                  }}
                  className={cx(
                    "flex flex-1 items-center gap-2 rounded-2xl px-2.5 py-2 text-left transition cursor-pointer border",
                    isViewing
                      ? "bg-[#45BA50]/10 border-[#45BA50]/40"
                      : isCurrentLive
                      ? "bg-slate-50 dark:bg-zinc-800/60 border-slate-200 dark:border-zinc-700"
                      : "bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-zinc-800/40",
                    isLockedFuture && "opacity-65",
                  )}
                >
                  <div
                    className={cx(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black transition-all",
                      isComplete
                        ? "bg-[#45BA50] text-white"
                        : isCurrentLive
                        ? "bg-white dark:bg-zinc-900 border-2 border-[#45BA50] text-[#45BA50]"
                        : "border border-slate-200 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500",
                    )}
                  >
                    {isComplete ? <RiCheckLine className="h-3.5 w-3.5 stroke-[3]" /> : index + 1}
                  </div>
                  <div className="min-w-0">
                    <span
                      className={cx(
                        "block truncate text-[11px] font-black leading-tight",
                        isViewing || isCurrentLive
                          ? "text-slate-900 dark:text-white"
                          : "text-slate-500 dark:text-zinc-400",
                      )}
                    >
                      {step.label}
                    </span>
                    <span className="block truncate text-[10px] text-slate-400 dark:text-zinc-500">
                      {step.hint}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

export default function ContractDetails({ contract, userId, initialHashQuery }: Props) {
  const router = useRouter();
  const { t, dateLocale, language, tEnum } = useLanguage();
  const { toast } = useFeedback();
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isFinalizingDraft, setIsFinalizingDraft] = useState(false);
  const [isTermsActionLoading, setIsTermsActionLoading] = useState(false);
  const [isCompletionActionLoading, setIsCompletionActionLoading] = useState(false);
  const [isJobLifecycleLoading, setIsJobLifecycleLoading] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [showFinalizeModal, setShowFinalizeModal] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [isSharingLocation, setIsSharingLocation] = useState(false);
  const [meetingLocationLabel, setMeetingLocationLabel] = useState("");
  const [preSignLocationState, setPreSignLocationState] = useState<{
    shared: boolean;
    latitude?: number | null;
    longitude?: number | null;
    label?: string | null;
  }>(() => ({
    shared: Boolean((contract as Record<string, unknown>).location_shared_before_signing),
    latitude: contract.client_latitude ?? ((contract as Record<string, unknown>).shared_latitude as number | null | undefined) ?? null,
    longitude: contract.client_longitude ?? ((contract as Record<string, unknown>).shared_longitude as number | null | undefined) ?? null,
    label: ((contract as Record<string, unknown>).shared_location_label as string | null | undefined) ?? contract.work_location ?? null,
  }));

  const handleShareMeetingLocation = async () => {
    if (!contract.job_id || isSharingLocation) return;
    setIsSharingLocation(true);
    try {
      let coords: { latitude?: number; longitude?: number } = {};
      if (typeof navigator !== "undefined" && navigator.geolocation) {
        coords = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
            () => resolve({}),
            { enableHighAccuracy: true, timeout: 6000 },
          );
        });
      }
      const res = await shareJobMeetingLocation(contract.job_id, {
        ...coords,
        label: meetingLocationLabel.trim() || undefined,
      });
      if (res.success) {
        setPreSignLocationState({
          shared: true,
          latitude: res.latitude ?? coords.latitude ?? preSignLocationState.latitude,
          longitude: res.longitude ?? coords.longitude ?? preSignLocationState.longitude,
          label: res.label ?? (meetingLocationLabel.trim() || preSignLocationState.label),
        });
        toast.success("Meeting location shared in chat and contract.");
        router.refresh();
      } else {
        toast.error(res.error || "Could not share meeting location.");
      }
    } finally {
      setIsSharingLocation(false);
    }
  };

  const handleRevokeMeetingLocation = async () => {
    if (!contract.job_id || isSharingLocation) return;
    setIsSharingLocation(true);
    try {
      const res = await revokeJobMeetingLocation(contract.job_id);
      if (res.success) {
        setPreSignLocationState((prev) => ({ ...prev, shared: false }));
        toast.success("Pre-contract meeting location hidden.");
        router.refresh();
      } else {
        toast.error(res.error || "Could not hide meeting location.");
      }
    } finally {
      setIsSharingLocation(false);
    }
  };
  const [termsRejectReason, setTermsRejectReason] = useState("");
  const [counterBudget, setCounterBudget] = useState("");
  const [counterDate, setCounterDate] = useState("");
  const [completionRejectReason, setCompletionRejectReason] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [draftError, setDraftError] = useState("");
  const [signatureConsent, setSignatureConsent] = useState({
    readCompletely: false,
    understandsTerms: false,
    voluntarilyAgrees: false,
    pinIsSignature: false,
  });

  const isClient = userId === contract.client_id;
  const backHref = isClient ? "/client/contracts" : "/worker/contracts";
  const hasClientSigned = !!contract.client_signed_at;
  const hasWorkerSigned = !!contract.worker_signed_at;
  const isFullySigned = hasClientSigned && hasWorkerSigned;
  const userHasSigned = isClient ? hasClientSigned : hasWorkerSigned;
  const signatureStatus = contract.signature_status || (isFullySigned ? "active" : hasClientSigned ? "pending_worker" : "pending_client");
  const contractStatus = contract.status || signatureStatus || "DRAFT";
  const isJobEnded =
    Boolean(contract.is_job_ended) ||
    ["completed", "payment_pending", "paid", "closed", "cancelled"].includes(
      String(contract.job_status || "").toLowerCase(),
    );
  const termsStatus = contract.terms_status || "draft";
  const canSign =
    contractStatus === "READY_FOR_SIGNATURE" ||
    (isClient && contractStatus === "WORKER_SIGNED") ||
    (!isClient && contractStatus === "CLIENT_SIGNED");
  const hasAllSignatureConsent = Object.values(signatureConsent).every(Boolean);
  const clientVerified = !!contract.client_verified;
  const workerVerified = !!contract.worker_verified;
  const bothPartiesVerified = clientVerified && workerVerified && !!contract.client_masked_fin && !!contract.worker_masked_fin;
  const canEditDraft = isClient && contractStatus === "DRAFT";
  const canWorkerReviewTerms = !isClient && contractStatus === "DRAFT" && termsStatus === "submitted";
  const canFinalizeDraft = canEditDraft && termsStatus === "accepted";
  const canClientReviewCompletion = isClient && contract.job_status === "completion_requested";
  const jobStatusLower = String(contract.job_status || "").toLowerCase();
  const activeDisputeId = (contract as Record<string, unknown>).active_dispute_id as string | undefined;
  const activeDisputeStatus = (contract as Record<string, unknown>).active_dispute_status as string | undefined;
  const isJobDisputed = jobStatusLower === "disputed" || Boolean(activeDisputeId);
  const canSharePreContractLocation =
    contractStatus !== "ACTIVE" &&
    !isJobEnded &&
    Boolean(contract.job_id) &&
    ["accepted", "active", "in_progress"].includes(jobStatusLower);
  const workflowStep = getWorkflowStepIndex(
    contractStatus,
    termsStatus,
    jobStatusLower,
    hasClientSigned,
    hasWorkerSigned,
  );
  const [activeStep, setActiveStep] = useState<GuidedStepIndex>(workflowStep);
  const [viewMode, setViewMode] = useState<"guided" | "dossier">("guided");
  const prevWorkflowStepRef = useRef<GuidedStepIndex>(workflowStep);

  useEffect(() => {
    if (prevWorkflowStepRef.current !== workflowStep) {
      prevWorkflowStepRef.current = workflowStep;
      setActiveStep(workflowStep);
    }
  }, [workflowStep]);

  const parsedRejection = parseRejectionReason(contract.terms_rejection_reason);

  const [draftForm, setDraftForm] = useState({
    jobTitle: contract.job_title || "",
    jobDescription: contract.job_description || contract.terms || "",
    workLocation: contract.work_location || "",
    paymentAmount: String(contract.payment_amount ?? contract.budget ?? ""),
    estimatedCompletionDate: formatDateTimeInput(contract.estimated_completion_date),
    materialsResponsibility: contract.materials_responsibility || "",
    additionalNotes: contract.additional_notes || "",
  });
  const displayPayment = draftForm.paymentAmount || contract.budget;

  useEffect(() => {
    const isTransitioning =
      contractStatus === "DRAFT" ||
      contractStatus === "READY_FOR_SIGNATURE" ||
      contractStatus === "CLIENT_SIGNED" ||
      contractStatus === "WORKER_SIGNED" ||
      contract.job_status === "completion_requested" ||
      contract.job_status === "in_progress";

    if (!isTransitioning) return;

    const interval = setInterval(() => {
      router.refresh();
    }, 8000);

    const onFocus = () => {
      router.refresh();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [contractStatus, contract.job_status, router]);

  const handleDownloadPdf = async () => {
    if (!contract.pdf_url || isDownloadingPdf) return;
    setIsDownloadingPdf(true);

    try {
      const pdfLangUrl = `${contract.pdf_url}${String(contract.pdf_url).includes("?") ? "&" : "?"}lang=${encodeURIComponent(language)}`;
      const response = await fetch(pdfLangUrl, {
        credentials: "include",
        cache: "no-store",
      });

      if (response.status === 401) {
        router.push("/login");
        return;
      }

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        toast.error(data?.error || t("contract.detail.err.pdfUnavailable"));
        return;
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `direskill-contract-${contract.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const updateDraftField = (field: keyof typeof draftForm, value: string) => {
    setDraftForm((current) => ({ ...current, [field]: value }));
    setDraftMessage("");
    setDraftError("");
  };

  const handleSaveDraft = async () => {
    setDraftMessage("");
    setDraftError("");

    if (!draftForm.jobTitle.trim() || draftForm.jobTitle.trim().length < 3) {
      setDraftError(t("contract.detail.err.titleReq"));
      return;
    }
    if (!draftForm.jobDescription.trim() || draftForm.jobDescription.trim().length < 5) {
      setDraftError(t("contract.detail.err.scopeReq"));
      return;
    }
    const amount = Number(draftForm.paymentAmount);
    if (!draftForm.paymentAmount || Number.isNaN(amount) || amount <= 0) {
      setDraftError(t("contract.detail.err.positiveAmount"));
      return;
    }
    if (!draftForm.estimatedCompletionDate) {
      setDraftError(t("contract.detail.err.completionDate"));
      return;
    }
    if (!draftForm.workLocation.trim()) {
      setDraftError(t("contract.detail.err.workLocation"));
      return;
    }
    if (!draftForm.materialsResponsibility.trim()) {
      setDraftError(t("contract.detail.err.materials"));
      return;
    }

    setIsSavingDraft(true);

    try {
      const result = await saveContractDraft(contract.id, draftForm);
      if (!result.success) {
        if (result.code === "CONTRACT_SETUP_REQUIRED") {
          router.push("/client/contract-setup");
          return;
        }
        setDraftError(result.error);
        return;
      }

      setDraftMessage(t("contract.detail.msg.draftSaved"));
      router.refresh();
    } catch {
      setDraftError(t("contract.detail.err.saveDraft"));
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleFinalizeDraft = async () => {
    setIsFinalizingDraft(true);
    setDraftError("");
    setDraftMessage("");

    try {
      const result = await finalizeContractDraft(contract.id);
      if (!result.success) {
        if (result.code === "CONTRACT_SETUP_REQUIRED") {
          router.push("/client/contract-setup");
          return;
        }
        setDraftError(result.error);
        setShowFinalizeModal(false);
        return;
      }

      setShowFinalizeModal(false);
      router.refresh();
    } catch {
      setDraftError(t("contract.detail.err.finalize"));
      setShowFinalizeModal(false);
    } finally {
      setIsFinalizingDraft(false);
    }
  };

  const handleAcceptTerms = async () => {
    setIsTermsActionLoading(true);
    setDraftError("");
    setDraftMessage("");

    try {
      const result = await acceptContractTerms(contract.id);
      if (!result.success) {
        if (result.code === "CONTRACT_SETUP_REQUIRED") {
          router.push("/worker/contract-setup");
          return;
        }
        setDraftError(result.error);
        return;
      }
      setDraftMessage(t("contract.detail.msg.termsAccepted"));
      router.refresh();
    } catch {
      setDraftError(t("contract.detail.err.acceptTerms"));
    } finally {
      setIsTermsActionLoading(false);
    }
  };

  const handleRejectTerms = async () => {
    if (!termsRejectReason.trim()) {
      setDraftError(t("contract.detail.err.rejectReason"));
      return;
    }

    setIsTermsActionLoading(true);
    setDraftError("");
    setDraftMessage("");

    try {
      const payload: CounterTermsInput = {
        reason: termsRejectReason.trim(),
        counterBudget: counterBudget ? Number(counterBudget) : null,
        counterDate: counterDate || null,
        counterNotes: null,
      };

      const result = await rejectContractTerms(contract.id, payload);
      if (!result.success) {
        setDraftError(result.error);
        return;
      }
      setShowRejectForm(false);
      setDraftMessage(t("contract.detail.msg.counterSent"));
      router.refresh();
    } catch {
      setDraftError(t("contract.detail.err.requestRev"));
    } finally {
      setIsTermsActionLoading(false);
    }
  };

  const handleConfirmCompletion = async () => {
    setIsCompletionActionLoading(true);
    setDraftError("");
    setDraftMessage("");

    try {
      const result = await confirmJobCompletion(contract.job_id);
      if (!result.success) {
        setDraftError(result.error);
        return;
      }
      setDraftMessage(t("contract.detail.msg.completionConfirmed"));
      router.push(`/client/pay/${contract.job_id}`);
    } catch {
      setDraftError(t("contract.detail.err.confirmCompletion"));
    } finally {
      setIsCompletionActionLoading(false);
    }
  };

  const handleRejectCompletion = async () => {
    setIsCompletionActionLoading(true);
    setDraftError("");
    setDraftMessage("");

    try {
      const result = await rejectJobCompletion(contract.job_id, completionRejectReason);
      if (!result.success) {
        setDraftError(result.error);
        return;
      }
      setDraftMessage(t("contract.detail.msg.completionRejected"));
      router.refresh();
    } catch {
      setDraftError(t("contract.detail.err.rejectCompletion"));
    } finally {
      setIsCompletionActionLoading(false);
    }
  };

  const handleStartJobFromContract = async () => {
    if (!contract.job_id || isJobLifecycleLoading) return;
    setIsJobLifecycleLoading(true);
    try {
      const res = await startJob(contract.job_id);
      if (res.success) {
        toast.success("Work started! Client has been notified.");
        router.refresh();
      } else {
        toast.error(res.error || "Could not start work.");
      }
    } finally {
      setIsJobLifecycleLoading(false);
    }
  };

  const handleRequestCompletionFromContract = async () => {
    if (!contract.job_id || isJobLifecycleLoading) return;
    setIsJobLifecycleLoading(true);
    try {
      const res = await completeJob(contract.job_id);
      if (res.success) {
        toast.success("Completion review requested! Client can now inspect and pay.");
        router.refresh();
      } else {
        toast.error(res.error || "Could not request completion.");
      }
    } finally {
      setIsJobLifecycleLoading(false);
    }
  };

  const handleSign = async (pin: string) => {
    setIsSigning(true);
    setIsPinModalOpen(false);

    try {
      const result = await signContract(contract.id, pin, hasAllSignatureConsent);
      if (!result.success) {
        if (result.code === "CONTRACT_SETUP_REQUIRED") {
          router.push(isClient ? "/client/contract-setup" : "/worker/contract-setup");
          return;
        }
        toast.error(result.error || t("contract.detail.err.signUnable"));
        return;
      }
      toast.success("Digital signature recorded!");
      router.refresh();
    } catch {
      toast.error(t("contract.detail.err.signError"));
    } finally {
      setIsSigning(false);
    }
  };

  return (
    <div className="w-full min-h-screen bg-[#f8fafc] dark:bg-[#09090b] text-slate-900 dark:text-zinc-100 pb-10 sm:pb-14 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-6">

        {/* ── Top Header & Breadcrumb ────────────────────────────────────── */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-zinc-800 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white dark:bg-zinc-800/80 border border-slate-200/80 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition active:scale-95 shadow-2xs"
              >
                <RiArrowLeftLine className="w-3.5 h-3.5" />
                <span>{t("contract.detail.back")}</span>
              </Link>
              <span className="text-slate-300 dark:text-zinc-700">•</span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] border border-emerald-500/30 dark:border-[#45BA50]/30 inline-flex items-center gap-1">
                <RiShieldCheckFill className="w-3.5 h-3.5 text-emerald-600 dark:text-[#a4fe47]" />
                <span>{t("contract.detail.smartBadge")}</span>
              </span>
              <span className="text-xs font-mono text-slate-400 dark:text-zinc-500">
                #{String(contract.id).slice(0, 8).toUpperCase()}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              {contract.job_title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-2xl">
              {t("contract.detail.subtitle")}
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            <StatusBadge status={contractStatus === "active" ? "contract_signed" : contractStatus} size="md" />
            {contract.pdf_url && (
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="inline-flex items-center gap-1.5 px-4 h-10 rounded-full text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 shadow-sm transition active:scale-95 cursor-pointer"
              >
                <RiDownloadLine className="w-4 h-4" />
                <span>{isDownloadingPdf ? t("contract.detail.exporting") : t("contract.detail.pdf")}</span>
              </button>
            )}
          </div>
        </header>

        <AiAssistPanel
          mode="contract"
          initialText={[
            contract.job_title,
            contract.job_description || contract.terms,
            contract.payment_amount ? `Amount: ${contract.payment_amount} ETB` : "",
            contract.estimated_completion_date ? `Completion date: ${contract.estimated_completion_date}` : "",
            contract.materials_responsibility ? `Materials: ${contract.materials_responsibility}` : "",
          ]
            .filter(Boolean)
            .join(". ")
            .slice(0, 2000)}
        />

        {/* ── Active Dispute Freeze Alert (visible immediately on any step) ── */}
        {isJobDisputed && (
          <section className="rounded-3xl border border-amber-500/40 bg-amber-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                <RiAlertLine className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 block">
                  Dispute Active · Status: {String(activeDisputeStatus || "open").replace(/_/g, " ")}
                </span>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                  Contract workflow is paused while DireSkill Dispute Mediation reviews the case.
                </p>
              </div>
            </div>
            <Link
              href={activeDisputeId ? `/${isClient ? "client" : "worker"}/disputes/${activeDisputeId}` : `/${isClient ? "client" : "worker"}/disputes`}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-amber-500 hover:bg-amber-600 px-4 h-10 text-xs font-bold text-black shrink-0 transition"
            >
              <span>Open Dispute Case</span>
              <RiArrowRightUpLine className="w-4 h-4" />
            </Link>
          </section>
        )}

        {/* ── Visual Workflow Stepper & Mode Switcher ───────────────────── */}
        <ContractWorkflowStepper
          currentStep={workflowStep}
          activeStep={activeStep}
          onSelectStep={setActiveStep}
          viewMode={viewMode}
          onToggleViewMode={setViewMode}
        />

        {/* ── 4-Card KPI Deal Strip with Sixpay Waves ────────────────────── */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          
          {/* KPI 1: Agreed Payment */}
          <div className="relative overflow-hidden p-4 rounded-3xl bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-[#45BA50] flex items-center justify-center shrink-0 border border-[#45BA50]/30 z-10">
              <RiCoinsLine className="w-5 h-5" />
            </div>
            <div className="min-w-0 z-10">
              <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white leading-tight truncate tabular-nums">
                {formatMoney(displayPayment)}
              </p>
              <p className="text-[10px] sm:text-xs font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider truncate">
                {t("contract.detail.kpi.milestone")}
              </p>
            </div>
            <div className="absolute -bottom-2 -right-4 w-28 h-12 opacity-20 pointer-events-none">
              <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full h-full stroke-[#45BA50] fill-none stroke-2">
                <path d="M0,25 Q25,5 50,20 T100,10" />
              </svg>
            </div>
          </div>

          {/* KPI 2: Completion Timeline */}
          <div className="relative overflow-hidden p-4 rounded-3xl bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0 border border-blue-500/20 z-10">
              <RiCalendarLine className="w-5 h-5" />
            </div>
            <div className="min-w-0 z-10">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                {draftForm.estimatedCompletionDate ? formatDateTime(draftForm.estimatedCompletionDate, t("contract.detail.pending"), dateLocale) : t("contract.detail.kpi.pendingReview")}
              </p>
              <p className="text-[10px] sm:text-xs font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider truncate mt-0.5">
                {t("contract.detail.kpi.schedule")}
              </p>
            </div>
            <div className="absolute -bottom-2 -right-4 w-28 h-12 opacity-20 pointer-events-none">
              <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full h-full stroke-blue-500 fill-none stroke-2">
                <path d="M0,20 Q30,35 60,15 T100,25" />
              </svg>
            </div>
          </div>

          {/* KPI 3: Job Site Location */}
          <div className="relative overflow-hidden p-4 rounded-3xl bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-purple-500/10 text-purple-500 flex items-center justify-center shrink-0 border border-purple-500/20 z-10">
              <RiMapPin2Line className="w-5 h-5" />
            </div>
            <div className="min-w-0 z-10">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                {!isClient && isJobEnded ? t("contract.detail.kpi.protectedEnded") : draftForm.workLocation || t("profile.banner.direDawa")}
              </p>
              <p className="text-[10px] sm:text-xs font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider truncate mt-0.5">
                {t("contract.detail.kpi.worksite")}
              </p>
            </div>
            <div className="absolute -bottom-2 -right-4 w-28 h-12 opacity-20 pointer-events-none">
              <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full h-full stroke-purple-500 fill-none stroke-2">
                <path d="M0,15 Q35,5 70,30 T100,10" />
              </svg>
            </div>
          </div>

          {/* KPI 4: Contract Protocol Status */}
          <div className="relative overflow-hidden p-4 rounded-3xl bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] flex items-center justify-center shrink-0 border border-emerald-500/30 dark:border-[#45BA50]/30 z-10">
              <RiFileShieldLine className="w-5 h-5" />
            </div>
            <div className="min-w-0 z-10">
              <div className="flex items-center gap-1.5">
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight capitalize truncate">
                  {tEnum("enum.status", String(contractStatus), String(contractStatus).replaceAll("_", " "))}
                </p>
                {contractStatus === "ACTIVE" && (
                  <span className="w-2 h-2 rounded-full bg-[#45BA50] animate-ping" />
                )}
              </div>
              <p className="text-[10px] sm:text-xs font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider truncate mt-0.5">
                {t("contract.detail.kpi.protocol")}
              </p>
            </div>
            <div className="absolute -bottom-2 -right-4 w-28 h-12 opacity-20 pointer-events-none">
              <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full h-full stroke-[#45BA50] fill-none stroke-2">
                <path d="M0,30 Q40,10 75,20 T100,5" />
              </svg>
            </div>
          </div>

        </section>

        {/* ── GUIDED ONE-STEP-AT-A-TIME WORKSPACE ───────────────────────── */}
        {viewMode === "guided" && (
          <MotionConfig reducedMotion="user">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`step-${activeStep}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: { duration: CONTRACT_MOTION_TIMING.enterSec, ease: CONTRACT_MOTION_EASE } }}
                exit={{ opacity: 0, y: -6, transition: { duration: CONTRACT_MOTION_TIMING.exitSec, ease: CONTRACT_MOTION_EASE } }}
                className="space-y-5"
              >
                {activeStep !== workflowStep && (() => {
                  const localizedSteps = GUIDED_STEPS_I18N[language === "am" || language === "om" ? language : "en"];
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs">
                      <span className="font-semibold text-amber-800 dark:text-amber-300">
                        {language === "am"
                          ? `ደረጃ ${activeStep + 1} (${localizedSteps[activeStep].label}) እየታየ ነው — የአሁኑ ደረጃ ${workflowStep + 1} (${localizedSteps[workflowStep].label}) ነው።`
                          : language === "om"
                          ? `Tarkaanfii ${activeStep + 1} (${localizedSteps[activeStep].label}) ilaalamaa jira — tarkaanfiin ammaa ${workflowStep + 1} (${localizedSteps[workflowStep].label}) dha.`
                          : `Viewing Step ${activeStep + 1} (${localizedSteps[activeStep].label}) — current live step is Step ${workflowStep + 1} (${localizedSteps[workflowStep].label}).`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveStep(workflowStep)}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-[11px] font-bold text-black hover:opacity-90 cursor-pointer"
                      >
                        <span>
                          {language === "am"
                            ? "ወደ አሁኑ ደረጃ ሂድ"
                            : language === "om"
                            ? "Gara Tarkaanfii Ammaatti Deemi"
                            : "Jump to Current Step"}
                        </span>
                        <RiArrowRightUpLine className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })()}

                {/* STEP 0: DRAFT & PROPOSE TERMS */}
                {activeStep === 0 && (
                  <div className="space-y-5">
                    {termsStatus === "rejected" && parsedRejection && (
                      <div className="rounded-3xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-5 shadow-xs space-y-3">
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div>
                            <span className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                              {t("contract.detail.counterBadge")}
                            </span>
                            <p className="text-xs text-slate-700 dark:text-zinc-300 mt-1">
                              {isClient ? t("contract.detail.counterDescClient") : t("contract.detail.counterDescWorker")}
                            </p>
                          </div>
                          {isClient && (parsedRejection.counterBudget || parsedRejection.counterDate) && (
                            <button
                              type="button"
                              onClick={() => {
                                if (parsedRejection.counterBudget) {
                                  setDraftForm((prev) => ({ ...prev, paymentAmount: String(parsedRejection.counterBudget) }));
                                }
                                if (parsedRejection.counterDate) {
                                  setDraftForm((prev) => ({ ...prev, estimatedCompletionDate: parsedRejection.counterDate! }));
                                }
                                setDraftMessage(t("contract.detail.appliedTermsMsg"));
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition cursor-pointer"
                            >
                              <RiFlashlightFill className="w-3.5 h-3.5" />
                              <span>{t("contract.detail.applyTerms")}</span>
                            </button>
                          )}
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2 text-xs">
                          {parsedRejection.counterBudget && (
                            <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/20">
                              <span className="text-slate-400">{t("contract.detail.desiredBudget")}</span>
                              <span className="ml-1.5 font-bold text-slate-900 dark:text-white">{formatMoney(parsedRejection.counterBudget)}</span>
                            </div>
                          )}
                          {parsedRejection.counterDate && (
                            <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/20">
                              <span className="text-slate-400">{t("contract.detail.desiredDate")}</span>
                              <span className="ml-1.5 font-bold text-slate-900 dark:text-white">{formatDateTime(parsedRejection.counterDate, t("contract.detail.pending"), dateLocale)}</span>
                            </div>
                          )}
                        </div>
                        {parsedRejection.reason && (
                          <p className="text-xs italic text-slate-700 dark:text-zinc-300">"{parsedRejection.reason}"</p>
                        )}
                      </div>
                    )}

                    <div className="rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-xs divide-y divide-slate-200/80 dark:divide-zinc-800 overflow-hidden">
                      <div className="p-5 sm:p-6 space-y-4">
                        <h3 className="text-base font-black text-slate-900 dark:text-white">
                          1. Contract Scope, Pay & Schedule
                        </h3>
                        <DraftField
                          label={t("contract.detail.field.titleLabel")}
                          value={draftForm.jobTitle}
                          readOnly={!canEditDraft}
                          required
                          onChange={(value) => updateDraftField("jobTitle", value)}
                          placeholder={t("contract.detail.field.titlePlaceholder")}
                          icon={RiBriefcaseLine}
                        />
                        <DraftField
                          label={t("contract.detail.field.scopeLabel")}
                          value={draftForm.jobDescription}
                          readOnly={!canEditDraft}
                          required
                          multiline
                          onChange={(value) => updateDraftField("jobDescription", value)}
                          placeholder={t("contract.detail.field.scopePlaceholder")}
                          icon={RiFileTextLine}
                        />
                        <div className="grid gap-4 sm:grid-cols-2">
                          <DraftField
                            label={t("contract.detail.field.compLabel")}
                            value={String(draftForm.paymentAmount ?? "")}
                            readOnly={!canEditDraft}
                            required
                            type="number"
                            unitBadge="ETB"
                            onChange={(value) => updateDraftField("paymentAmount", value)}
                            placeholder="0"
                            icon={RiCoinsLine}
                          />
                          <DraftField
                            label={t("contract.detail.field.dateLabel")}
                            value={draftForm.estimatedCompletionDate}
                            readOnly={!canEditDraft}
                            required
                            type="datetime-local"
                            min={new Date().toISOString().slice(0, 19)}
                            onChange={(value) => updateDraftField("estimatedCompletionDate", value)}
                            icon={RiCalendarLine}
                          />
                        </div>
                        <DraftField
                          label={t("contract.detail.field.locLabel")}
                          value={!isClient && isJobEnded ? t("contract.detail.kpi.protectedEnded") : draftForm.workLocation}
                          readOnly={!canEditDraft}
                          required
                          onChange={(value) => updateDraftField("workLocation", value)}
                          placeholder={t("contract.detail.field.locPlaceholder")}
                          icon={RiMapPin2Line}
                        />
                        <DraftField
                          label={t("contract.detail.field.matLabel")}
                          value={draftForm.materialsResponsibility}
                          readOnly={!canEditDraft}
                          required
                          multiline
                          onChange={(value) => updateDraftField("materialsResponsibility", value)}
                          placeholder={t("contract.detail.field.matPlaceholder")}
                          icon={RiBriefcaseLine}
                        />
                        <DraftField
                          label={t("contract.detail.field.notesLabel")}
                          value={draftForm.additionalNotes}
                          readOnly={!canEditDraft}
                          multiline
                          onChange={(value) => updateDraftField("additionalNotes", value)}
                          placeholder={t("contract.detail.field.notesPlaceholder")}
                          icon={RiFileTextLine}
                        />
                      </div>

                      {(draftError || draftMessage) && (
                        <div className="p-4">
                          {draftError && (
                            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs font-bold text-rose-600 dark:text-rose-400">
                              {draftError}
                            </div>
                          )}
                          {draftMessage && (
                            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-[#45BA50]/30 text-xs font-bold text-[#45BA50]">
                              {draftMessage}
                            </div>
                          )}
                        </div>
                      )}

                      {canEditDraft ? (
                        <div className="p-5 bg-slate-50/80 dark:bg-zinc-800/40 flex flex-col sm:flex-row gap-3">
                          <button
                            type="button"
                            onClick={handleSaveDraft}
                            disabled={isSavingDraft || isFinalizingDraft}
                            className="inline-flex min-h-[48px] px-6 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-sm font-bold shadow-[0_2px_10px_rgba(69,186,80,0.3)] disabled:opacity-50 transition active:scale-[0.98] cursor-pointer"
                          >
                            <RiSave3Line className="w-4 h-4" />
                            <span>
                              {isSavingDraft
                                ? t("contract.detail.btn.saving")
                                : termsStatus === "rejected"
                                ? t("contract.detail.btn.saveResubmit")
                                : termsStatus === "draft"
                                ? t("contract.detail.btn.saveInitial")
                                : t("contract.detail.btn.updateProposed")}
                            </span>
                          </button>
                          {canFinalizeDraft && (
                            <button
                              type="button"
                              onClick={() => setActiveStep(1)}
                              className="inline-flex min-h-[48px] px-5 items-center justify-center gap-2 rounded-2xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-slate-900 dark:text-white hover:bg-slate-50 transition cursor-pointer"
                            >
                              <span>Next: Finalize & Lock</span>
                              <RiArrowRightUpLine className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="p-5 bg-slate-50/80 dark:bg-zinc-800/40 flex items-center justify-between gap-3">
                          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                            {contractStatus === "DRAFT"
                              ? "Waiting for client to send or update draft terms."
                              : "Contract terms are locked and immutable."}
                          </p>
                          {workflowStep > 0 && (
                            <button
                              type="button"
                              onClick={() => setActiveStep(workflowStep)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#45BA50] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <span>Go to Current Step</span>
                              <RiArrowRightUpLine className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 1: REVIEW TERMS, COUNTER OR LOCK */}
                {activeStep === 1 && (
                  <div className="space-y-5">
                    <div className="rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 p-5 sm:p-6 shadow-xs space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-4">
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-[#45BA50]">
                            Step 2 • Terms Review & Finalization
                          </span>
                          <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                            {termsStatus === "accepted"
                              ? "Both Parties Agreed — Ready to Lock"
                              : canWorkerReviewTerms
                              ? "Review Proposed Contract Terms"
                              : "Awaiting Counterparty Review"}
                          </h3>
                        </div>
                        {canEditDraft && termsStatus === "submitted" && (
                          <button
                            type="button"
                            onClick={() => setActiveStep(0)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-300 dark:border-zinc-700 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <RiEditLine className="w-3.5 h-3.5" />
                            <span>Edit Proposal</span>
                          </button>
                        )}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 text-xs">
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800">
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Payment</span>
                          <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">{formatMoney(displayPayment)}</p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800">
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Completion Target</span>
                          <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                            {draftForm.estimatedCompletionDate ? formatDateTime(draftForm.estimatedCompletionDate, t("contract.detail.pending"), dateLocale) : "—"}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800 sm:col-span-2">
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Scope & Materials</span>
                          <p className="text-xs text-slate-700 dark:text-zinc-300 mt-1 whitespace-pre-wrap">{draftForm.jobDescription}</p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2">
                            <strong className="text-slate-700 dark:text-zinc-200">Materials:</strong> {draftForm.materialsResponsibility || "—"}
                          </p>
                        </div>
                      </div>

                      {canWorkerReviewTerms && (
                        !showRejectForm ? (
                          <div className="flex flex-col sm:flex-row gap-3 pt-1">
                            <button
                              type="button"
                              onClick={handleAcceptTerms}
                              disabled={isTermsActionLoading}
                              className="inline-flex min-h-[48px] px-6 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-sm font-bold shadow-[0_2px_10px_rgba(69,186,80,0.3)] transition active:scale-[0.98] cursor-pointer"
                            >
                              <RiCheckboxCircleFill className="w-4 h-4 text-[#a4fe47]" />
                              <span>{isTermsActionLoading ? t("contract.detail.btn.processing") : t("contract.detail.btn.acceptTerms")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowRejectForm(true)}
                              disabled={isTermsActionLoading}
                              className="inline-flex min-h-[48px] px-5 items-center justify-center gap-2 rounded-2xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition cursor-pointer"
                            >
                              <RiCloseCircleLine className="w-4 h-4" />
                              <span>{t("contract.detail.btn.requestRevisions")}</span>
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3 rounded-2xl border border-rose-200 dark:border-rose-500/20 bg-rose-50/50 dark:bg-rose-500/5 p-4">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                                {t("contract.detail.counterFormTitle")}
                              </span>
                              <button type="button" onClick={() => setShowRejectForm(false)} className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer">
                                {t("contract.detail.btn.cancel")}
                              </button>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={counterBudget}
                                onChange={(e) => setCounterBudget(sanitizePositiveDecimalInput(e.target.value))}
                                placeholder={String(contract.payment_amount || contract.budget || "1000")}
                                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3.5 py-2 text-xs font-bold text-slate-900 dark:text-white"
                              />
                              <input
                                type="datetime-local"
                                step="1"
                                value={counterDate}
                                min={new Date().toISOString().slice(0, 19)}
                                onChange={(e) => setCounterDate(e.target.value)}
                                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3.5 py-2 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <textarea
                              value={termsRejectReason}
                              onChange={(event) => setTermsRejectReason(event.target.value)}
                              rows={3}
                              placeholder={t("contract.detail.counterReasonPlaceholder")}
                              className="w-full rounded-xl border border-rose-300 dark:border-rose-500/30 bg-white dark:bg-zinc-800 p-3 text-xs text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={handleRejectTerms}
                              disabled={isTermsActionLoading || !termsRejectReason.trim()}
                              className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                            >
                              {isTermsActionLoading ? t("contract.detail.btn.submitting") : t("contract.detail.btn.sendCounter")}
                            </button>
                          </div>
                        )
                      )}

                      {canFinalizeDraft && (
                        <button
                          type="button"
                          onClick={() => setShowFinalizeModal(true)}
                          disabled={isFinalizingDraft}
                          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-sm font-black shadow-[0_2px_12px_rgba(69,186,80,0.3)] transition active:scale-[0.98] cursor-pointer"
                        >
                          <RiLockLine className="w-4 h-4" />
                          <span>{t("contract.detail.btn.finalize")}</span>
                        </button>
                      )}

                      {contractStatus === "DRAFT" && isClient && termsStatus === "submitted" && (
                        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-700 dark:text-amber-300">
                          {t("contract.detail.awaitingArtisanClient", { name: contract.worker_name || t("contract.detail.roleWorker") })}
                        </div>
                      )}

                      {contractStatus === "DRAFT" && !isClient && termsStatus === "accepted" && (
                        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-[#45BA50]/30 text-xs font-semibold text-emerald-700 dark:text-[#a4fe47]">
                          {t("contract.detail.termsAgreedWorker")}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 2: DIGITAL PIN SIGNING */}
                {activeStep === 2 && (
                  <div className="rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 p-5 sm:p-6 shadow-xs space-y-5">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#45BA50]">
                        Step 3 • Digital Signatures & Fayda Identity
                      </span>
                      <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                        Sign Contract with Secure PIN
                      </h3>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <SignatureRow label={t("contract.detail.sigClient")} name={contract.client_name} signedAt={contract.client_signed_at} />
                      <SignatureRow label={t("contract.detail.sigWorker")} name={contract.worker_name} signedAt={contract.worker_signed_at} />
                      <VerificationStatusRow label={t("contract.detail.roleClient")} verified={clientVerified} maskedFin={contract.client_masked_fin} />
                      <VerificationStatusRow label={t("contract.detail.roleWorker")} verified={workerVerified} maskedFin={contract.worker_masked_fin} />
                    </div>

                    {contractStatus === "ACTIVE" ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-emerald-500/12 border border-[#45BA50]/30">
                        <span className="text-xs font-bold text-emerald-700 dark:text-[#a4fe47]">
                          {t("contract.detail.status.activeExec")}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveStep(3)}
                          className="rounded-full bg-[#45BA50] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          Continue to Active Work →
                        </button>
                      </div>
                    ) : contractStatus === "DRAFT" ? (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/70 dark:border-zinc-800 text-xs text-slate-500">
                        {t("contract.detail.status.draftHint")}
                      </div>
                    ) : !bothPartiesVerified && canSign && !userHasSigned ? (
                      <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs font-bold text-rose-500">
                        {t("contract.detail.status.kycReq")}
                      </div>
                    ) : !canSign ? (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/70 dark:border-zinc-800 text-xs font-bold text-slate-600 dark:text-zinc-300">
                        {userHasSigned ? t("contract.detail.status.waitOther") : t("contract.detail.status.notReady")}
                      </div>
                    ) : !userHasSigned ? (
                      <div className="space-y-3 pt-1">
                        <div className="space-y-2">
                          {[
                            ["readCompletely", t("contract.detail.consent.1")],
                            ["understandsTerms", t("contract.detail.consent.2")],
                            ["voluntarilyAgrees", t("contract.detail.consent.3")],
                            ["pinIsSignature", t("contract.detail.consent.4")],
                          ].map(([key, label]) => (
                            <label key={key} className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-800/30 cursor-pointer text-xs font-medium text-slate-800 dark:text-zinc-200">
                              <input
                                type="checkbox"
                                checked={signatureConsent[key as keyof typeof signatureConsent]}
                                onChange={(e) =>
                                  setSignatureConsent((curr) => ({
                                    ...curr,
                                    [key]: e.target.checked,
                                  }))
                                }
                                className="mt-0.5 h-4 w-4 accent-[#45BA50] cursor-pointer"
                              />
                              <span className="leading-snug">{label}</span>
                            </label>
                          ))}
                        </div>

                        <ContractTermsLink className="px-1" />

                        <button
                          type="button"
                          onClick={() => setIsPinModalOpen(true)}
                          disabled={isSigning || !hasAllSignatureConsent || !bothPartiesVerified}
                          className="inline-flex min-h-[48px] py-3 px-5 w-full items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-sm font-black shadow-[0_2px_12px_rgba(69,186,80,0.35)] disabled:opacity-50 disabled:cursor-not-allowed transition active:scale-[0.98] cursor-pointer"
                        >
                          <RiShieldCheckFill className="w-4 h-4 text-[#a4fe47]" />
                          <span>{isSigning ? t("contract.detail.btn.signing") : t("contract.detail.btn.signPin")}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs font-bold text-amber-600 dark:text-amber-400">
                        {t("contract.detail.status.waitCounter")}
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 3: ACTIVE WORK & COMPLETION SIGN-OFF */}
                {activeStep === 3 && (
                  <div className="space-y-5">
                    <div className="rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 p-5 sm:p-6 shadow-xs space-y-4">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-[#45BA50]">
                          Step 4 • Active Job & Completion Verification
                        </span>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                          {jobStatusLower === "completion_requested"
                            ? isClient
                              ? "Worker Marked Job Complete — Review & Approve"
                              : "Completion Review Submitted"
                            : jobStatusLower === "in_progress"
                            ? "Work In Progress"
                            : "Contract Signed & Ready to Start"}
                        </h3>
                      </div>

                      {!isClient && jobStatusLower === "active" && (
                        <button
                          type="button"
                          onClick={handleStartJobFromContract}
                          disabled={isJobLifecycleLoading}
                          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-sm font-black shadow-[0_2px_12px_rgba(69,186,80,0.3)] transition active:scale-[0.98] cursor-pointer disabled:opacity-50"
                        >
                          <RiFlashlightFill className="w-4 h-4 text-[#a4fe47]" />
                          <span>{isJobLifecycleLoading ? "Starting..." : "Start Work Now"}</span>
                        </button>
                      )}

                      {!isClient && jobStatusLower === "in_progress" && (
                        <button
                          type="button"
                          onClick={handleRequestCompletionFromContract}
                          disabled={isJobLifecycleLoading}
                          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-sm font-black shadow-[0_2px_12px_rgba(69,186,80,0.3)] transition active:scale-[0.98] cursor-pointer disabled:opacity-50"
                        >
                          <RiCheckboxCircleFill className="w-4 h-4 text-[#a4fe47]" />
                          <span>{isJobLifecycleLoading ? "Submitting..." : "Mark Work Complete & Request Client Review"}</span>
                        </button>
                      )}

                      {!isClient && jobStatusLower === "completion_requested" && (
                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-700 dark:text-amber-300">
                          Waiting for {contract.client_name || "the client"} to confirm completion and release your payout via Chapa.
                        </div>
                      )}

                      {isClient && (jobStatusLower === "active" || jobStatusLower === "in_progress") && (
                        <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-xs font-semibold text-blue-700 dark:text-blue-300">
                          {jobStatusLower === "in_progress"
                            ? `${contract.worker_name || "Worker"} is currently working on your job. Once they finish, they'll submit a completion request here.`
                            : `Contract is active! Waiting for ${contract.worker_name || "worker"} to start work.`}
                        </div>
                      )}

                      {canClientReviewCompletion && (
                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-3">
                          <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                            {t("contract.detail.completionBadge")}
                          </span>
                          <p className="text-xs text-slate-700 dark:text-zinc-300">
                            {t("contract.detail.completionDesc")}
                          </p>
                          <textarea
                            value={completionRejectReason}
                            onChange={(event) => setCompletionRejectReason(event.target.value)}
                            placeholder={t("contract.detail.completionRejectPlaceholder")}
                            className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-3 text-xs text-slate-900 dark:text-white outline-none focus:border-amber-500"
                          />
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <button
                              type="button"
                              onClick={handleConfirmCompletion}
                              disabled={isCompletionActionLoading}
                              className="inline-flex min-h-[46px] px-5 flex-1 items-center justify-center rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-xs sm:text-sm font-bold transition active:scale-[0.98] cursor-pointer"
                            >
                              {isCompletionActionLoading ? "Processing..." : t("contract.detail.btn.confirmPay")}
                            </button>
                            <button
                              type="button"
                              onClick={handleRejectCompletion}
                              disabled={isCompletionActionLoading || !completionRejectReason.trim()}
                              className="inline-flex min-h-[46px] px-5 items-center justify-center rounded-2xl border border-rose-300 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                            >
                              {t("contract.detail.btn.reject")}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 4: CHAPA PAYMENT, RATING & LEGAL DOSSIER */}
                {activeStep === 4 && (
                  <div className="space-y-5">
                    <div className="rounded-3xl border border-[#45BA50]/30 bg-white dark:bg-zinc-900/90 p-5 sm:p-6 shadow-xs space-y-4">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-[#45BA50]">
                          {language === "am"
                            ? "ደረጃ 5 • የቻፓ ክፍያ፣ ግምገማ እና የህግ መዝገብ"
                            : language === "om"
                            ? "Tarkaanfii 5 • Kaffaltii Chapa, Madaallii fi Galmee Seeraa"
                            : "Step 5 • Payout, Rating & Legal Archive"}
                        </span>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                          {jobStatusLower === "paid" || jobStatusLower === "closed"
                            ? language === "am"
                              ? "ክፍያው ተፈጽሞ ሥራው ተጠናቋል"
                              : language === "om"
                              ? "Kaffaltiin Raawwatamee Hojiin Xumurameera"
                              : "Direct Chapa Payment Completed & Job Closed"
                            : language === "am"
                            ? "ሥራው ተረጋግጧል — ለቻፓ ክፍያ ዝግጁ ነው"
                            : language === "om"
                            ? "Hojiin Mirkanaa'era — Kaffaltii Chapaaf Qophaa'e"
                            : "Completion Approved — Ready for Chapa Payment"}
                        </h3>
                      </div>

                      {isClient && ["completed", "payment_pending"].includes(jobStatusLower) && contract.job_id && (
                        <Link
                          href={`/client/pay/${contract.job_id}`}
                          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-sm font-black shadow-[0_2px_12px_rgba(69,186,80,0.3)] transition"
                        >
                          <RiBankCardLine className="w-5 h-5" />
                          <span>Proceed to Chapa Payment ({formatMoney(displayPayment)})</span>
                        </Link>
                      )}

                      {!isClient && ["completed", "payment_pending"].includes(jobStatusLower) && (
                        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-[#45BA50]/30 text-xs font-semibold text-emerald-700 dark:text-[#a4fe47]">
                          {contract.client_name || "Client"} confirmed completion! Awaiting final Chapa payment release.
                        </div>
                      )}

                      {["paid", "closed"].includes(jobStatusLower) && contract.job_id && (
                        <div className="flex flex-col sm:flex-row gap-3">
                          <Link
                            href={isClient ? `/client/rate/${contract.job_id}` : `/worker/rate/${contract.job_id}`}
                            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-xs sm:text-sm font-bold transition"
                          >
                            <RiStarFill className="w-4 h-4 text-[#a4fe47]" />
                            <span>Rate {isClient ? "Artisan" : "Client"} Experience</span>
                          </Link>
                          {isClient && (
                            <Link
                              href={`/client/pay/${contract.job_id}`}
                              className="inline-flex min-h-[46px] px-5 items-center justify-center gap-2 rounded-2xl border border-slate-300 dark:border-zinc-700 text-xs font-bold text-slate-800 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition"
                            >
                              <RiBankCardLine className="w-4 h-4" />
                              <span>View Payment Receipt</span>
                            </Link>
                          )}
                        </div>
                      )}
                    </div>

                    <DocumentEvidenceCard
                      contractId={contract.id}
                      viewerRole={isClient ? "client" : "worker"}
                      pdfUrl={contract.pdf_url}
                      documentHash={contract.document_hash}
                      qrCodeDataUrl={contract.qr_code_data_url}
                      activatedAt={contract.activated_at}
                      initialHashQuery={initialHashQuery}
                    />
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </MotionConfig>
        )}

        {/* ── Optional Pre-Contract Meeting Location (Accepted Jobs before signing) ── */}
        {canSharePreContractLocation && (viewMode === "dossier" || activeStep <= 2) && (
          <section className="rounded-3xl border border-border-button-default bg-background-primary-default p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-accent-50 dark:bg-accent-950/40 text-accent-700 dark:text-accent-300 flex items-center justify-center shrink-0 border border-accent-200 dark:border-accent-800">
                  <RiMapPin2Line className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-caption-1-semibold uppercase tracking-wider text-text-tertiary">
                    Optional Pre-Contract Meetup
                  </span>
                  <h3 className="text-body-medium font-bold text-text-primary">
                    {preSignLocationState.shared
                      ? "Meeting / Site Location Shared"
                      : "Share Meeting Location Before Signing (Optional)"}
                  </h3>
                  <p className="text-body-2-regular text-text-secondary">
                    {preSignLocationState.shared
                      ? `Visible to both parties for on-site inspection (${preSignLocationState.label || contract.work_location}).`
                      : "Need to inspect the job site or meet before signing the contract? Either party can optionally share coordinates now."}
                  </p>
                </div>
              </div>

              {preSignLocationState.shared ? (
                <button
                  type="button"
                  onClick={handleRevokeMeetingLocation}
                  disabled={isSharingLocation}
                  className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-full text-xs font-semibold border border-border-button-default hover:border-border-button-hover bg-background-secondary-default text-text-primary transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isSharingLocation ? "Updating..." : "Hide Location"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleShareMeetingLocation}
                  disabled={isSharingLocation}
                  className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-full text-xs font-bold bg-accent-600 hover:bg-accent-700 text-white transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RiMapPin2Line className="w-4 h-4" />
                  <span>{isSharingLocation ? "Sharing..." : "Share Meeting Location"}</span>
                </button>
              )}
            </div>

            {!preSignLocationState.shared && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={meetingLocationLabel}
                  onChange={(e) => setMeetingLocationLabel(e.target.value)}
                  placeholder={`Optional landmark or meetup note (default: ${contract.work_location})`}
                  className="flex-1 h-10 px-3 rounded-xl border border-border-button-default bg-background-secondary-default text-body-2-regular text-text-primary placeholder:text-text-placeholder outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                />
              </div>
            )}

            {preSignLocationState.shared && (
              <div className="rounded-2xl overflow-hidden border border-border-button-default">
                <JobSiteMap
                  workLocation={preSignLocationState.label || contract.work_location}
                  latitude={preSignLocationState.latitude ?? contract.client_latitude}
                  longitude={preSignLocationState.longitude ?? contract.client_longitude}
                  jobTitle={contract.job_title}
                  clientName={contract.client_name}
                />
              </div>
            )}
          </section>
        )}

        {/* ── Active On-Site Location & Direct Call Banner ────────────────── */}
        {contractStatus === "ACTIVE" && !isJobEnded && (viewMode === "dossier" || activeStep === 3) && (
          <section className="rounded-3xl border border-[#45BA50]/30 bg-emerald-500/[0.06] dark:bg-[#45BA50]/10 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#45BA50]/20 text-emerald-700 dark:text-[#a4fe47] flex items-center justify-center shrink-0 border border-[#45BA50]/30">
                  <RiMapPin2Line className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#45BA50]">
                    {t("contract.detail.activeSiteBadge")}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {t("contract.detail.activeSiteTitle")}
                  </h3>
                </div>
              </div>

              {(isClient ? contract.worker_phone : contract.client_phone) && (
                <a
                  href={`tel:${isClient ? contract.worker_phone : contract.client_phone}`}
                  className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-full text-xs font-bold bg-[#45BA50] hover:bg-[#3ca346] text-white shadow-[0_2px_10px_rgba(69,186,80,0.3)] transition active:scale-95 cursor-pointer self-start sm:self-auto"
                >
                  <RiPhoneLine className="w-4 h-4" />
                  <span>{t("contract.detail.callDirect", { role: isClient ? t("contract.detail.roleWorker") : t("contract.detail.roleClient"), phone: isClient ? contract.worker_phone : contract.client_phone })}</span>
                </a>
              )}
            </div>

            <div className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-zinc-800">
              <JobSiteMap
                workLocation={preSignLocationState.label || contract.work_location}
                latitude={contract.client_latitude}
                longitude={contract.client_longitude}
                jobTitle={contract.job_title}
                clientName={contract.client_name}
              />
            </div>
          </section>
        )}

        {/* ── Full Contract Dossier (shown in Full Contract mode) ──────── */}
        {viewMode === "dossier" && (
        <>
        {/* ── Parties Legal Dossier ───────────────────────────────────────── */}
        <section className="rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800/80 pb-3">
            <div className="flex items-center gap-2">
              <RiShieldCheckFill className="w-4 h-4 text-[#45BA50]" />
              <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-200">
                {t("contract.detail.signatoriesTitle")}
              </span>
            </div>
            <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500">
              {t("contract.detail.faydaBacked")}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_1fr] items-center">
            {/* Client Party */}
            <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0 border border-blue-500/20 overflow-hidden">
                {contract.client_avatar ? (
                  <img src={contract.client_avatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <img src="/default-avatar.svg" alt="" className="w-8 h-8 opacity-80" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    {t("contract.detail.employer")}
                  </span>
                  {clientVerified ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#45BA50]">
                      <RiShieldCheckFill className="w-3 h-3 text-emerald-600 dark:text-[#a4fe47]" />
                      <span>{t("contract.detail.faydaVerified")}</span>
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-slate-400">{t("contract.detail.unverified")}</span>
                  )}
                </div>
                <p className="truncate text-sm font-black text-slate-900 dark:text-white mt-0.5">
                  {contract.client_name || t("contract.detail.clientFallback")}
                </p>
                <p className="font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                  {contractStatus === "ACTIVE" && !isJobEnded && contract.client_phone
                    ? `${t("contract.detail.telPrefix")} ${contract.client_phone}`
                    : isJobEnded
                    ? t("contract.detail.contactHidden")
                    : contract.client_masked_fin
                    ? `FIN: ${contract.client_masked_fin}`
                    : t("contract.detail.phoneProtected")}
                </p>
              </div>
            </div>

            {/* Handshake Bridge */}
            <div className="hidden lg:flex flex-col items-center justify-center px-2">
              <div className="w-8 h-8 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-400 dark:text-zinc-400 flex items-center justify-center shadow-xs">
                <RiArrowLeftRightLine className="w-4 h-4 text-[#45BA50]" />
              </div>
            </div>

            {/* Worker Party */}
            <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] flex items-center justify-center shrink-0 border border-emerald-500/30 dark:border-[#45BA50]/30 overflow-hidden">
                {contract.worker_avatar ? (
                  <img src={contract.worker_avatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <img src="/images/worker_holding_card.png" alt="" className="w-10 h-10 object-contain" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-[#a4fe47]">
                    {t("contract.detail.artisanPro")}
                  </span>
                  {workerVerified ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#45BA50]">
                      <RiShieldCheckFill className="w-3 h-3 text-emerald-600 dark:text-[#a4fe47]" />
                      <span>{t("contract.detail.faydaVerified")}</span>
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-slate-400">{t("contract.detail.unverified")}</span>
                  )}
                </div>
                <p className="truncate text-sm font-black text-slate-900 dark:text-white mt-0.5">
                  {contract.worker_name || t("contract.detail.workerFallback")}
                </p>
                <p className="font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                  {contractStatus === "ACTIVE" && !isJobEnded && contract.worker_phone
                    ? `${t("contract.detail.telPrefix")} ${contract.worker_phone}`
                    : isJobEnded
                    ? t("contract.detail.contactHidden")
                    : contract.worker_masked_fin
                    ? `FIN: ${contract.worker_masked_fin}`
                    : t("contract.detail.phoneProtected")}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Main Dual-Column Content Grid ──────────────────────────────── */}
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.9fr)]">
          
          {/* Left Column: Contract Terms & Scope of Work */}
          <div className="space-y-5">
            
            {/* Status Alert Banners */}
            {termsStatus === "rejected" && (
              <div className="rounded-3xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-5 shadow-xs space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/20">
                    <RiAlertLine className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      {t("contract.detail.counterBadge")}
                    </span>
                    <p className="text-xs text-slate-700 dark:text-zinc-300 mt-0.5 leading-relaxed">
                      {isClient
                        ? t("contract.detail.counterDescClient")
                        : t("contract.detail.counterDescWorker")}
                    </p>
                  </div>
                </div>

                {parsedRejection && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/20 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                        {t("contract.detail.proposedAdjustments")}
                      </span>
                      {isClient && (parsedRejection.counterBudget || parsedRejection.counterDate) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (parsedRejection.counterBudget) {
                              setDraftForm((prev) => ({ ...prev, paymentAmount: String(parsedRejection.counterBudget) }));
                            }
                            if (parsedRejection.counterDate) {
                              setDraftForm((prev) => ({ ...prev, estimatedCompletionDate: parsedRejection.counterDate! }));
                            }
                            setDraftMessage(t("contract.detail.appliedTermsMsg"));
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-600 dark:text-rose-300 hover:bg-rose-500/25 transition cursor-pointer"
                        >
                          <RiFlashlightFill className="w-3.5 h-3.5" />
                          <span>{t("contract.detail.applyTerms")}</span>
                        </button>
                      )}
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2 text-xs">
                      {parsedRejection.counterBudget && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-700/60">
                          <span className="text-slate-400 dark:text-zinc-500">{t("contract.detail.desiredBudget")}</span>
                          <span className="ml-1.5 font-bold text-slate-900 dark:text-white">{formatMoney(parsedRejection.counterBudget)}</span>
                        </div>
                      )}
                      {parsedRejection.counterDate && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/60 dark:border-zinc-700/60">
                          <span className="text-slate-400 dark:text-zinc-500">{t("contract.detail.desiredDate")}</span>
                          <span className="ml-1.5 font-bold text-slate-900 dark:text-white">{formatDateTime(parsedRejection.counterDate, t("contract.detail.pending"), dateLocale)}</span>
                        </div>
                      )}
                    </div>

                    {parsedRejection.reason && (
                      <p className="text-xs text-slate-700 dark:text-zinc-300 italic pt-1 border-t border-slate-100 dark:border-zinc-800">
                        "{parsedRejection.reason}"
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {termsStatus === "submitted" && (
              <div className="rounded-3xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-5 shadow-xs flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/20">
                  <RiTimeLine className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {t("contract.detail.awaitingArtisanBadge")}
                  </span>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 mt-0.5 leading-relaxed">
                    {isClient
                      ? t("contract.detail.awaitingArtisanClient", { name: contract.worker_name || t("contract.detail.roleWorker") })
                      : t("contract.detail.awaitingArtisanWorker", { name: contract.client_name || t("contract.detail.roleClient") })}
                  </p>
                </div>
              </div>
            )}

            {termsStatus === "accepted" && (
              <div className="rounded-3xl border border-emerald-300 dark:border-[#45BA50]/30 bg-emerald-50 dark:bg-[#45BA50]/10 p-5 shadow-xs flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] flex items-center justify-center shrink-0 border border-emerald-500/30 dark:border-[#45BA50]/30">
                  <RiCheckboxCircleFill className="w-5 h-5 text-emerald-600 dark:text-[#a4fe47]" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-black uppercase tracking-wider text-[#45BA50]">
                    {t("contract.detail.termsAgreedBadge")}
                  </span>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 mt-0.5 leading-relaxed">
                    {isClient
                      ? t("contract.detail.termsAgreedClient")
                      : t("contract.detail.termsAgreedWorker")}
                  </p>
                </div>
              </div>
            )}

            {/* UNIFIED CONTRACT DOCUMENT SHEET */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-xs divide-y divide-slate-200/80 dark:divide-zinc-800 overflow-hidden">
              
              {/* Section 1: Scope of Work */}
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0 border border-blue-500/20">
                    <RiBriefcaseLine className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {t("contract.detail.sec1Title")}
                    </h3>
                    <p className="text-xs text-slate-400 dark:text-zinc-500">
                      {t("contract.detail.sec1Sub")}
                    </p>
                  </div>
                </div>

                <div className="space-y-4 pt-1">
                  <DraftField
                    label={t("contract.detail.field.titleLabel")}
                    value={draftForm.jobTitle}
                    readOnly={!canEditDraft}
                    required
                    onChange={(value) => updateDraftField("jobTitle", value)}
                    placeholder={t("contract.detail.field.titlePlaceholder")}
                    helperText={t("contract.detail.field.titleHelper")}
                    icon={RiBriefcaseLine}
                  />
                  <DraftField
                    label={t("contract.detail.field.scopeLabel")}
                    value={draftForm.jobDescription}
                    readOnly={!canEditDraft}
                    required
                    multiline
                    onChange={(value) => updateDraftField("jobDescription", value)}
                    placeholder={t("contract.detail.field.scopePlaceholder")}
                    helperText={t("contract.detail.field.scopeHelper")}
                    icon={RiFileTextLine}
                  />
                </div>
              </div>

              {/* Section 2: Financial Terms & Timeline */}
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] flex items-center justify-center shrink-0 border border-emerald-500/30 dark:border-[#45BA50]/30">
                    <RiCoinsLine className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {t("contract.detail.sec2Title")}
                    </h3>
                    <p className="text-xs text-slate-400 dark:text-zinc-500">
                      {t("contract.detail.sec2Sub")}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 pt-1">
                  <DraftField
                    label={t("contract.detail.field.compLabel")}
                    value={String(draftForm.paymentAmount ?? "")}
                    readOnly={!canEditDraft}
                    required
                    type="number"
                    unitBadge="ETB"
                    onChange={(value) => updateDraftField("paymentAmount", value)}
                    placeholder="0"
                    helperText={t("contract.detail.field.compHelper")}
                    icon={RiCoinsLine}
                  />
                  <DraftField
                    label={t("contract.detail.field.dateLabel")}
                    value={draftForm.estimatedCompletionDate}
                    readOnly={!canEditDraft}
                    required
                    type="datetime-local"
                    min={new Date().toISOString().slice(0, 19)}
                    onChange={(value) => updateDraftField("estimatedCompletionDate", value)}
                    helperText={t("contract.detail.field.dateHelper")}
                    icon={RiCalendarLine}
                  />
                  <div className="sm:col-span-2">
                    <DraftField
                      label={t("contract.detail.field.locLabel")}
                      value={draftForm.workLocation}
                      readOnly={!canEditDraft}
                      required
                      onChange={(value) => updateDraftField("workLocation", value)}
                      placeholder={t("contract.detail.field.locPlaceholder")}
                      helperText={t("contract.detail.field.locHelper")}
                      icon={RiMapPin2Line}
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Legal Responsibilities & Materials */}
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-purple-500/10 text-purple-500 flex items-center justify-center shrink-0 border border-purple-500/20">
                    <RiShieldCheckFill className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {t("contract.detail.sec3Title")}
                    </h3>
                    <p className="text-xs text-slate-400 dark:text-zinc-500">
                      {t("contract.detail.sec3Sub")}
                    </p>
                  </div>
                </div>

                <div className="space-y-4 pt-1">
                  <DraftField
                    label={t("contract.detail.field.matLabel")}
                    value={draftForm.materialsResponsibility}
                    readOnly={!canEditDraft}
                    required
                    multiline
                    onChange={(value) => updateDraftField("materialsResponsibility", value)}
                    placeholder={t("contract.detail.field.matPlaceholder")}
                    helperText={t("contract.detail.field.matHelper")}
                    icon={RiBriefcaseLine}
                  />
                  <DraftField
                    label={t("contract.detail.field.notesLabel")}
                    value={draftForm.additionalNotes}
                    readOnly={!canEditDraft}
                    multiline
                    onChange={(value) => updateDraftField("additionalNotes", value)}
                    placeholder={t("contract.detail.field.notesPlaceholder")}
                    helperText={t("contract.detail.field.notesHelper")}
                    icon={RiFileTextLine}
                  />
                </div>
              </div>

              {/* Feedback Alert messages */}
              {(draftError || draftMessage) && (
                <div className="p-5">
                  {draftError && (
                    <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs sm:text-sm font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                      <RiAlertLine className="w-4 h-4 shrink-0" />
                      <span>{draftError}</span>
                    </div>
                  )}
                  {draftMessage && (
                    <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-[#45BA50]/30 text-xs sm:text-sm font-bold text-[#45BA50] flex items-center gap-2">
                      <RiCheckboxCircleFill className="w-4 h-4 text-emerald-600 dark:text-[#a4fe47] shrink-0" />
                      <span>{draftMessage}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Client Draft Action Bar */}
              {canEditDraft && (
                <div className="p-5 bg-slate-50/80 dark:bg-zinc-800/40 border-t border-slate-200/80 dark:border-zinc-800 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      disabled={isSavingDraft || isFinalizingDraft}
                      className="inline-flex min-h-[46px] py-2.5 px-5 flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-700/80 disabled:opacity-50 transition active:scale-[0.98] cursor-pointer shadow-2xs"
                    >
                      <RiSave3Line className="w-4 h-4 text-[#45BA50]" />
                      <span>
                        {isSavingDraft
                          ? t("contract.detail.btn.saving")
                          : termsStatus === "rejected"
                          ? t("contract.detail.btn.saveResubmit")
                          : termsStatus === "draft"
                          ? t("contract.detail.btn.saveInitial")
                          : t("contract.detail.btn.updateProposed")}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowFinalizeModal(true)}
                      disabled={isSavingDraft || isFinalizingDraft || !canFinalizeDraft}
                      className={cx(
                        "inline-flex min-h-[46px] py-2.5 px-5 flex-1 items-center justify-center gap-2 rounded-2xl text-xs sm:text-sm font-bold transition active:scale-[0.98]",
                        canFinalizeDraft
                          ? "bg-[#45BA50] hover:bg-[#3ca346] text-white shadow-[0_2px_10px_rgba(69,186,80,0.3)] cursor-pointer"
                          : "bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-600 cursor-not-allowed"
                      )}
                    >
                      <RiLockLine className="w-4 h-4" />
                      <span>{t("contract.detail.btn.finalize")}</span>
                    </button>
                  </div>

                  {!canFinalizeDraft && (
                    <p className="text-center text-[11px] text-slate-400 dark:text-zinc-500 leading-relaxed">
                      {termsStatus === "submitted"
                        ? t("contract.detail.hint.waitAccept")
                        : termsStatus === "rejected"
                        ? t("contract.detail.hint.waitRevise")
                        : t("contract.detail.hint.waitSubmit")}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Worker Terms Review Action Card */}
            {canWorkerReviewTerms && (
              <div className="rounded-3xl border border-[#45BA50]/30 bg-white dark:bg-zinc-900/90 p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] flex items-center justify-center shrink-0 border border-emerald-500/30 dark:border-[#45BA50]/30">
                    <RiBriefcaseLine className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-[#a4fe47]">
                      {t("contract.detail.artisanActionBadge")}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {t("contract.detail.artisanActionTitle")}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed mt-1">
                      {t("contract.detail.artisanActionDesc", { amount: formatMoney(displayPayment) })}
                    </p>
                  </div>
                </div>

                {!showRejectForm ? (
                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleAcceptTerms}
                      disabled={isTermsActionLoading}
                      className="inline-flex min-h-[46px] py-2.5 px-5 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-xs sm:text-sm font-bold shadow-[0_2px_10px_rgba(69,186,80,0.3)] transition active:scale-[0.98] cursor-pointer"
                    >
                      <RiCheckboxCircleFill className="w-4 h-4 text-[#a4fe47]" />
                      <span>{isTermsActionLoading ? t("contract.detail.btn.processing") : t("contract.detail.btn.acceptTerms")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRejectForm(true)}
                      disabled={isTermsActionLoading}
                      className="inline-flex min-h-[46px] py-2.5 px-5 flex-1 items-center justify-center gap-2 rounded-2xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-xs sm:text-sm font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition active:scale-[0.98] cursor-pointer"
                    >
                      <RiCloseCircleLine className="w-4 h-4" />
                      <span>{t("contract.detail.btn.requestRevisions")}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-2xl border border-rose-200 dark:border-rose-500/20 bg-rose-50/50 dark:bg-rose-500/5 p-4 sm:p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                        {t("contract.detail.counterFormTitle")}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowRejectForm(false)}
                        className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                      >
                        {t("contract.detail.btn.cancel")}
                      </button>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-zinc-300 mb-1">
                          {t("contract.detail.counterCompLabel")}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={counterBudget}
                          onChange={(e) => setCounterBudget(sanitizePositiveDecimalInput(e.target.value))}
                          placeholder={String(contract.payment_amount || contract.budget || "1000")}
                          className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-rose-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-zinc-300 mb-1">
                          {t("contract.detail.counterDateLabel")}
                        </label>
                        <input
                          type="datetime-local"
                          step="1"
                          value={counterDate}
                          min={new Date().toISOString().slice(0, 19)}
                          onChange={(e) => setCounterDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-rose-500 [color-scheme:light] dark:[color-scheme:dark]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-zinc-300 mb-1">
                        {t("contract.detail.counterReasonLabel")} <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        value={termsRejectReason}
                        onChange={(event) => setTermsRejectReason(event.target.value)}
                        rows={3}
                        placeholder={t("contract.detail.counterReasonPlaceholder")}
                        className="w-full rounded-xl border border-rose-300 dark:border-rose-500/30 bg-white dark:bg-zinc-800 p-3 text-xs sm:text-sm text-slate-900 dark:text-white outline-none focus:border-rose-500"
                      />
                    </div>

                    <div className="flex gap-3 pt-1">
                      <button
                        type="button"
                        onClick={handleRejectTerms}
                        disabled={isTermsActionLoading || !termsRejectReason.trim()}
                        className="inline-flex min-h-[42px] py-2 px-5 flex-1 items-center justify-center rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold transition active:scale-[0.98] cursor-pointer"
                      >
                        {isTermsActionLoading ? t("contract.detail.btn.submitting") : t("contract.detail.btn.sendCounter")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Right Column: Signatures, Identity Verification, and Evidence */}
          <aside className="space-y-5">
            
            {/* Signatures Dossier Card */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800/80 pb-3">
                <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-200">
                  {t("contract.detail.sigsTitle")}
                </span>
                <RiCheckDoubleLine className="w-4 h-4 text-[#45BA50]" />
              </div>

              <div className="space-y-2.5">
                <SignatureRow label={t("contract.detail.sigClient")} name={contract.client_name} signedAt={contract.client_signed_at} />
                <SignatureRow label={t("contract.detail.sigWorker")} name={contract.worker_name} signedAt={contract.worker_signed_at} />
              </div>

              {/* Fayda Identity Verification Rows */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-zinc-800/80">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  {t("contract.detail.identityCompliance")}
                </p>
                <VerificationStatusRow label={t("contract.detail.roleClient")} verified={clientVerified} maskedFin={contract.client_masked_fin} />
                <VerificationStatusRow label={t("contract.detail.roleWorker")} verified={workerVerified} maskedFin={contract.worker_masked_fin} />
                {!bothPartiesVerified && (
                  <p className="text-[11px] font-bold text-rose-500 leading-tight">
                    {t("contract.detail.bothFaydaNotice")}
                  </p>
                )}
              </div>

              {/* Completion Review (If requested by worker) */}
              {canClientReviewCompletion && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-3">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-500">
                    {t("contract.detail.completionBadge")}
                  </span>
                  <p className="text-xs text-slate-700 dark:text-zinc-300">
                    {t("contract.detail.completionDesc")}
                  </p>
                  <textarea
                    value={completionRejectReason}
                    onChange={(event) => setCompletionRejectReason(event.target.value)}
                    placeholder={t("contract.detail.completionRejectPlaceholder")}
                    className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-amber-500"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmCompletion}
                      disabled={isCompletionActionLoading}
                      className="inline-flex min-h-[40px] py-2 px-4 flex-1 items-center justify-center rounded-xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-xs font-bold transition active:scale-[0.98] cursor-pointer"
                    >
                      {t("contract.detail.btn.confirmPay")}
                    </button>
                    <button
                      type="button"
                      onClick={handleRejectCompletion}
                      disabled={isCompletionActionLoading || !completionRejectReason.trim()}
                      className="inline-flex min-h-[40px] py-2 px-4 flex-1 items-center justify-center rounded-xl border border-rose-300 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold transition active:scale-[0.98] cursor-pointer"
                    >
                      {t("contract.detail.btn.reject")}
                    </button>
                  </div>
                </div>
              )}

              {/* Sign Contract Section */}
              {contractStatus === "ACTIVE" ? (
                <div className="p-3.5 rounded-2xl bg-emerald-500/15 dark:bg-[#134e27]/35 border border-emerald-500/30 dark:border-[#45BA50]/30 text-xs font-bold text-emerald-700 dark:text-[#a4fe47] flex items-center gap-2">
                  <RiShieldCheckFill className="w-4 h-4 text-emerald-600 dark:text-[#a4fe47] shrink-0" />
                  <span>{t("contract.detail.status.activeExec")}</span>
                </div>
              ) : contractStatus === "DRAFT" ? (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800 text-xs font-medium text-slate-500 dark:text-zinc-400 leading-relaxed">
                  {t("contract.detail.status.draftHint")}
                </div>
              ) : !bothPartiesVerified && canSign && !userHasSigned ? (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs font-bold text-rose-500">
                  {t("contract.detail.status.kycReq")}
                </div>
              ) : !canSign ? (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/40 border border-slate-200/60 dark:border-zinc-800 text-xs font-bold text-slate-500 dark:text-zinc-400">
                  {userHasSigned ? t("contract.detail.status.waitOther") : t("contract.detail.status.notReady")}
                </div>
              ) : !userHasSigned ? (
                <div className="space-y-3 pt-2">
                  <div className="space-y-2">
                    {[
                      ["readCompletely", t("contract.detail.consent.1")],
                      ["understandsTerms", t("contract.detail.consent.2")],
                      ["voluntarilyAgrees", t("contract.detail.consent.3")],
                      ["pinIsSignature", t("contract.detail.consent.4")],
                    ].map(([key, label]) => (
                      <label key={key} className="flex items-start gap-2.5 p-2.5 rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-800/30 cursor-pointer text-xs font-medium text-slate-800 dark:text-zinc-200">
                        <input
                          type="checkbox"
                          checked={signatureConsent[key as keyof typeof signatureConsent]}
                          onChange={(e) =>
                            setSignatureConsent((curr) => ({
                              ...curr,
                              [key]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-[#45BA50] cursor-pointer"
                        />
                        <span className="leading-snug">{label}</span>
                      </label>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsPinModalOpen(true)}
                    disabled={isSigning || !hasAllSignatureConsent || !bothPartiesVerified}
                    className="inline-flex min-h-[48px] py-3 px-5 w-full items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-xs sm:text-sm font-black shadow-[0_2px_12px_rgba(69,186,80,0.35)] disabled:opacity-50 disabled:cursor-not-allowed transition active:scale-[0.98] cursor-pointer"
                  >
                    <RiShieldCheckFill className="w-4 h-4 text-[#a4fe47]" />
                    <span>{isSigning ? t("contract.detail.btn.signing") : t("contract.detail.btn.signPin")}</span>
                  </button>
                </div>
              ) : isFullySigned ? (
                <div className="p-3.5 rounded-2xl bg-emerald-500/15 dark:bg-[#134e27]/35 border border-emerald-500/30 dark:border-[#45BA50]/30 text-xs font-bold text-emerald-700 dark:text-[#a4fe47]">
                  {t("contract.detail.status.bothSigned")}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs font-bold text-amber-500 flex items-center gap-2">
                  <RiTimeLine className="w-4 h-4 shrink-0" />
                  <span>{t("contract.detail.status.waitCounter")}</span>
                </div>
              )}
            </div>

            {/* Cryptographic & PDF Evidence Dossier */}
            <DocumentEvidenceCard
              contractId={contract.id}
              viewerRole={isClient ? "client" : "worker"}
              pdfUrl={contract.pdf_url}
              documentHash={contract.document_hash}
              qrCodeDataUrl={contract.qr_code_data_url}
              activatedAt={contract.activated_at}
              initialHashQuery={initialHashQuery}
            />
          </aside>

        </section>
        </>
        )}

      </div>

      {/* ── Security PIN Verification Modal ─────────────────────────────── */}
      <PinVerificationModal
        isOpen={isPinModalOpen}
        onClose={() => setIsPinModalOpen(false)}
        onVerify={handleSign}
        title={t("contract.detail.pinModalTitle")}
        description={t("contract.detail.pinModalDesc")}
      />

      {/* ── Finalize Draft Confirmation Dialog ───────────────────────────── */}
      {showFinalizeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:bg-[#134e27]/35 dark:text-[#a4fe47] flex items-center justify-center shrink-0 border border-emerald-500/30 dark:border-[#45BA50]/30">
                <RiLockLine className="w-5 h-5 text-emerald-600 dark:text-[#a4fe47]" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {t("contract.detail.finalizeTitle")}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                  {t("contract.detail.finalizeDesc")}
                </p>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowFinalizeModal(false)}
                disabled={isFinalizingDraft}
                className="inline-flex min-h-[44px] py-2.5 px-4 flex-1 items-center justify-center rounded-2xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-slate-700 dark:text-zinc-300 hover:bg-slate-50 transition cursor-pointer"
              >
                {t("contract.detail.btn.cancel")}
              </button>
              <button
                type="button"
                onClick={handleFinalizeDraft}
                disabled={isFinalizingDraft}
                className="inline-flex min-h-[44px] py-2.5 px-4 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#45BA50] hover:bg-[#3ca346] text-white text-xs font-bold shadow-[0_2px_10px_rgba(69,186,80,0.3)] transition cursor-pointer"
              >
                {isFinalizingDraft ? (
                  <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                ) : (
                  <RiCheckboxCircleFill className="w-4 h-4 text-[#a4fe47]" />
                )}
                <span>{isFinalizingDraft ? t("contract.detail.btn.finalizing") : t("contract.detail.btn.confirmLock")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
