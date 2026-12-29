"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { completeContractSetup } from "@/lib/actions/contract-setup";
import { submitClientIdentityVerification } from "@/lib/actions/profile";
import { prepareFaydaDocumentUpload } from "@/lib/fayda-client-upload";
import { ContractTermsLink } from "@/components/legal/ContractTermsModal";
import {
  RiCheckDoubleLine,
  RiLock2Fill,
  RiFileTextLine,
  RiShieldCheckFill,
  RiArrowLeftSLine,
  RiCheckboxCircleFill,
  RiKeyLine,
  RiPencilLine,
  RiArrowRightLine,
  RiEyeLine,
  RiEyeOffLine,
  RiUploadCloud2Line,
  RiTimeLine,
  RiAlertLine,
  RiRefreshLine,
} from "@remixicon/react";

/* ── draw-svg Skill: Digital Biometric Contract Seal ── */
function ContractBiometricSealSvg({ className = "w-10 h-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <circle cx="20" cy="20" r="18" fill="#059669" fillOpacity="0.12" stroke="#10b981" strokeWidth="1.5" />
      <path
        d="M20 10 C 25.5 10, 30 14.5, 30 20 C 30 25.5, 25.5 30, 20 30"
        stroke="#10b981"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M20 14 C 23.3 14, 26 16.7, 26 20 C 26 23.3, 23.3 26, 20 26"
        stroke="#34d399"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="3" fill="#10b981" />
    </svg>
  );
}

interface Props {
  role: "client" | "worker";
  completed: boolean;
  completedAt?: string | null;
  returnTo?: string;
  identityStatus?: string;
  identityReason?: string | null;
  maskedFin?: string | null;
}

export default function ContractSetupContent({
  role,
  completed,
  completedAt,
  returnTo,
  identityStatus = "approved",
  identityReason,
  maskedFin,
}: Props) {
  const { t, dateLocale } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const effectiveReturnTo = returnTo || searchParams.get("returnTo") || null;

  const [clientIdentityStatus, setClientIdentityStatus] = useState(
    role === "client" ? identityStatus : "approved"
  );
  const [clientMaskedFin, setClientMaskedFin] = useState<string | null>(maskedFin ?? null);
  const [finNumber, setFinNumber] = useState("");
  const [showFin, setShowFin] = useState(false);
  const [faydaDocDataUrl, setFaydaDocDataUrl] = useState("");
  const [faydaDocName, setFaydaDocName] = useState("");
  const [preparingDoc, setPreparingDoc] = useState(false);
  const [identitySubmitting, setIdentitySubmitting] = useState(false);
  const [identityError, setIdentityError] = useState("");
  const [identitySubmittedMsg, setIdentitySubmittedMsg] = useState("");

  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [acceptedSignatureUse, setAcceptedSignatureUse] = useState(false);
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(completed);

  const clientNeedsIdentityStep = role === "client" && clientIdentityStatus !== "approved";

  const handleFaydaFileChange = async (file: File | null) => {
    if (!file) return;
    setIdentityError("");
    setPreparingDoc(true);
    try {
      const prepared = await prepareFaydaDocumentUpload(file);
      if (!prepared.ok) {
        setIdentityError(prepared.error);
        return;
      }
      setFaydaDocDataUrl(prepared.dataUrl);
      setFaydaDocName(prepared.fileName);
    } finally {
      setPreparingDoc(false);
    }
  };

  const handleIdentitySubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIdentityError("");
    setIdentitySubmittedMsg("");

    if (!/^\d{12}$/.test(finNumber)) {
      setIdentityError(t("settings.errFinDigits"));
      return;
    }
    if (!faydaDocDataUrl) {
      setIdentityError(t("settings.errVerificationBoth"));
      return;
    }

    setIdentitySubmitting(true);
    try {
      const res = await submitClientIdentityVerification({
        faydaFinNumber: finNumber,
        faydaDocDataUrl,
      });
      if (!res.success) {
        setIdentityError(res.error || t("settings.errVerificationSubmit"));
        return;
      }
      setClientIdentityStatus("pending");
      if ("maskedFin" in res && res.maskedFin) {
        setClientMaskedFin(res.maskedFin);
      }
      setIdentitySubmittedMsg("Your Fayda identity document was submitted for admin verification.");
      router.refresh();
    } catch {
      setIdentityError(t("settings.errUnexpected"));
    } finally {
      setIdentitySubmitting(false);
    }
  };

  const dashboardHref = role === "worker" ? "/worker/dashboard" : "/client/dashboard";
  const backHref = effectiveReturnTo || dashboardHref;

  const canSubmit = useMemo(() => {
    return acceptedPolicy && acceptedSignatureUse && /^\d{4}$/.test(pin) && pin === confirmPin && !submitting;
  }, [acceptedPolicy, acceptedSignatureUse, pin, confirmPin, submitting]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const result = await completeContractSetup({
        pin,
        confirmPin,
        acceptedPolicy,
        acceptedSignatureUse,
      });

      if (!result.success) {
        setError(result.error);
        return;
      }

      setSuccess(true);
      router.refresh();

      if (effectiveReturnTo) {
        setTimeout(() => {
          router.push(effectiveReturnTo);
        }, 1200);
      }
    } catch {
      setError(t("contractSetup.errUnable"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-10 sm:pb-14 pt-2 px-4 sm:px-6 font-['Inter',system-ui,sans-serif] text-text-primary">
      {/* ── Top Header ── */}
      <header className="flex items-center justify-between pb-4 border-b border-border-button-default">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push(backHref)}
            className="w-10 h-10 rounded-2xl border border-border-button-default bg-background-secondary-default hover:bg-background-secondary-hover text-text-primary flex items-center justify-center shadow-xs transition active:scale-95 cursor-pointer"
            aria-label={effectiveReturnTo ? t("contractSetup.backPrevAria") : t("contractSetup.backDashAria")}
          >
            <RiArrowLeftSLine className="w-6 h-6" />
          </button>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
              {t("contractSetup.badge")}
            </p>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-text-primary">
              {t("contractSetup.title")}
            </h1>
            <p className="text-xs sm:text-sm text-text-secondary mt-0.5 leading-relaxed">
              {t("contractSetup.subtitle")}
            </p>
          </div>
        </div>

        <ContractBiometricSealSvg className="w-10 h-10 shrink-0 hidden sm:block" />
      </header>

      {/* ── Client 2-Step Verification -> Contract PIN Progress ── */}
      {role === "client" && (
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            className={`rounded-2xl border p-4 flex items-center gap-3 ${
              clientIdentityStatus === "approved"
                ? "border-emerald-500/30 bg-emerald-500/10"
                : "border-emerald-500/40 bg-background-primary-default shadow-xs"
            }`}
          >
            <div
              className={`size-8 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                clientIdentityStatus === "approved"
                  ? "bg-emerald-500 text-white"
                  : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {clientIdentityStatus === "approved" ? <RiCheckDoubleLine className="size-4" /> : "1"}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-text-tertiary">Step 1</p>
              <p className="text-xs font-bold text-text-primary truncate">{t("settings.faydaVerification")}</p>
            </div>
          </div>

          <div
            className={`rounded-2xl border p-4 flex items-center gap-3 ${
              clientNeedsIdentityStep
                ? "border-border-button-default bg-background-secondary-default/60 opacity-75"
                : success
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : "border-emerald-500/40 bg-background-primary-default shadow-xs"
            }`}
          >
            <div
              className={`size-8 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                success
                  ? "bg-emerald-500 text-white"
                  : clientNeedsIdentityStep
                    ? "bg-background-tertiary-default text-text-tertiary"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {success ? <RiCheckDoubleLine className="size-4" /> : "2"}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-text-tertiary">Step 2</p>
              <p className="text-xs font-bold text-text-primary truncate">{t("contractSetup.title")}</p>
            </div>
          </div>
        </section>
      )}

      {/* ── Client Step 1: Inline Fayda Verification Gate ── */}
      {clientNeedsIdentityStep ? (
        clientIdentityStatus === "pending" ? (
          <section className="rounded-3xl border border-amber-500/30 bg-amber-500/10 p-6 sm:p-8 shadow-sm space-y-5">
            <div className="flex items-start gap-4">
              <div className="size-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <RiTimeLine className="size-6" />
              </div>
              <div className="space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
                  Step 1 of 2 &bull; Pending Approval
                </p>
                <h2 className="text-lg font-black text-text-primary tracking-tight">
                  Fayda Identity Under Review
                </h2>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {identitySubmittedMsg || t("settings.pendingVerification")} Once an administrator approves your Fayda identity
                  {clientMaskedFin ? ` (${clientMaskedFin})` : ""}, Contract PIN setup will unlock here automatically.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => router.refresh()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-zinc-950 dark:bg-zinc-100 px-5 text-xs font-black uppercase tracking-wider text-white dark:text-zinc-950 transition hover:opacity-90 cursor-pointer"
              >
                <RiRefreshLine className="size-4" />
                <span>Check Verification Status</span>
              </button>
              <button
                type="button"
                onClick={() => router.push(dashboardHref)}
                className="inline-flex h-11 items-center justify-center rounded-full border border-border-button-default bg-background-primary-default px-5 text-xs font-black uppercase tracking-wider text-text-primary hover:bg-background-secondary-hover transition cursor-pointer"
              >
                {t("contractSetup.dashboardBtn")}
              </button>
            </div>
          </section>
        ) : clientIdentityStatus === "suspended" ? (
          <section className="rounded-3xl border border-red-500/30 bg-red-500/10 p-6 sm:p-8 space-y-4">
            <div className="flex items-start gap-3.5">
              <RiAlertLine className="size-6 text-red-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-base font-black text-text-primary">Identity Access Restricted</h2>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  {identityReason || "Your account cannot create or sign contracts while identity verification is restricted. Please contact support."}
                </p>
              </div>
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleIdentitySubmit}
            className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 shadow-sm space-y-6"
          >
            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Step 1 of 2 &bull; Required Before Contracts
              </p>
              <h2 className="text-lg font-black text-text-primary tracking-tight">
                {t("settings.faydaVerification")}
              </h2>
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                {t("settings.faydaVerificationDesc")}
              </p>
              {(clientIdentityStatus === "rejected" || clientIdentityStatus === "resubmission_requested" || clientIdentityStatus === "revoked") && (
                <div className="mt-2 rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs font-bold text-red-600 dark:text-red-400">
                  {clientIdentityStatus === "revoked" ? t("settings.revoked") : t("settings.rejected")}
                  {identityReason ? `: ${identityReason}` : " — please submit a clear Fayda ID document and your 12-digit FIN."}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-wider text-text-tertiary">
                {t("settings.faydaFin")}
              </label>
              <div className="relative">
                <input
                  type={showFin ? "text" : "password"}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={12}
                  required
                  value={finNumber}
                  onChange={(e) => {
                    setIdentityError("");
                    setFinNumber(e.target.value.replace(/\D/g, "").slice(0, 12));
                  }}
                  placeholder={t("verification.resubmit.fin_placeholder")}
                  className="h-14 w-full rounded-2xl border border-border-button-default bg-background-secondary-default pl-4 pr-12 text-sm font-bold text-text-primary outline-none focus:ring-2 focus:ring-emerald-500/30 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowFin((v) => !v)}
                  aria-label={showFin ? t("settings.hideFin") : t("settings.showFin")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 flex size-9 items-center justify-center rounded-xl text-text-secondary hover:text-text-primary cursor-pointer"
                >
                  {showFin ? <RiEyeOffLine className="size-4" /> : <RiEyeLine className="size-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-wider text-text-tertiary">
                {t("settings.uploadFaydaDoc")}
              </label>
              <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border-button-default bg-background-secondary-default px-4 py-4 text-center transition hover:border-emerald-500/50">
                <input
                  type="file"
                  className="hidden"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(e) => {
                    void handleFaydaFileChange(e.target.files?.[0] || null);
                    e.target.value = "";
                  }}
                />
                <RiUploadCloud2Line className="size-5 text-emerald-500" />
                <span className="text-xs font-bold text-text-primary">
                  {preparingDoc ? "Preparing document..." : faydaDocName || t("settings.uploadFaydaDoc")}
                </span>
                <span className="text-[11px] text-text-tertiary">PNG, JPG, WEBP, or PDF</span>
              </label>
            </div>

            {identityError && (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs font-bold text-red-600 dark:text-red-400">
                {identityError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="submit"
                disabled={identitySubmitting || preparingDoc}
                className="flex h-13 sm:h-14 flex-1 items-center justify-center gap-2 rounded-full bg-[#134e27] hover:bg-[#1a6834] text-[#a4fe47] text-xs sm:text-sm font-black uppercase tracking-wider shadow-md disabled:opacity-50 transition active:scale-[0.98] cursor-pointer"
              >
                {identitySubmitting ? t("verification.resubmit.submitting") : t("settings.submitVerification")}
              </button>
              <button
                type="button"
                onClick={() => router.push(dashboardHref)}
                className="flex h-13 sm:h-14 sm:w-48 items-center justify-center rounded-full border border-border-button-default bg-background-secondary-default text-text-primary hover:bg-background-secondary-hover text-xs font-black uppercase tracking-wider transition cursor-pointer"
              >
                {t("contractSetup.dashboardBtn")}
              </button>
            </div>
          </form>
        )
      ) : (
        <>

      {/* ── Already Completed Banner ── */}
      {success && (
        <section className="rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-5 sm:p-6 shadow-sm">
          <div className="flex items-start gap-3.5">
            <RiCheckboxCircleFill className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                {t("contractSetup.verifiedTitle")}
              </h2>
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                {completedAt
                  ? t("contractSetup.verifiedDateDesc", { date: new Date(completedAt).toLocaleDateString(dateLocale) })
                  : t("contractSetup.verifiedDesc")}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* ── 4 Architecture Columns (draw-svg + BoardUI cards) ── */}
      <section className="grid gap-4 sm:grid-cols-2">
        {[
          {
            title: t("contractSetup.feat1Title"),
            body: t("contractSetup.feat1Desc"),
            icon: RiPencilLine,
          },
          {
            title: t("contractSetup.feat2Title"),
            body: t("contractSetup.feat2Desc"),
            icon: RiLock2Fill,
          },
          {
            title: t("contractSetup.feat3Title"),
            body: t("contractSetup.feat3Desc"),
            icon: RiFileTextLine,
          },
          {
            title: t("contractSetup.feat4Title"),
            body: t("contractSetup.feat4Desc"),
            icon: RiShieldCheckFill,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.title}
              className="rounded-3xl border border-border-button-default bg-background-primary-default p-5 shadow-xs flex items-start gap-3.5"
            >
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xs font-black uppercase tracking-wider text-text-primary">{item.title}</h3>
                <p className="text-xs text-text-secondary leading-relaxed">{item.body}</p>
              </div>
            </article>
          );
        })}
      </section>

      {/* ── PIN Setup Form ── */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 shadow-sm space-y-6"
      >
        <div className="space-y-2">
          <h2 className="text-base font-black text-text-primary tracking-tight">{t("contractSetup.formTitle")}</h2>
          <p className="text-xs text-text-secondary leading-relaxed">
            {t("contractSetup.formDesc")}
          </p>
        </div>

        {/* Checkbox 1 */}
        <label className="flex items-start gap-3 p-4 rounded-2xl border border-border-button-default bg-background-secondary-default hover:bg-background-secondary-hover cursor-pointer transition-all">
          <input
            type="checkbox"
            checked={acceptedPolicy}
            onChange={(event) => setAcceptedPolicy(event.target.checked)}
            className="mt-1 h-4 w-4 accent-emerald-500"
          />
          <span className="text-xs sm:text-sm font-bold text-text-primary leading-snug">
            {t("contractSetup.agree1")}
          </span>
        </label>

        {/* Checkbox 2 */}
        <label className="flex items-start gap-3 p-4 rounded-2xl border border-border-button-default bg-background-secondary-default hover:bg-background-secondary-hover cursor-pointer transition-all">
          <input
            type="checkbox"
            checked={acceptedSignatureUse}
            onChange={(event) => setAcceptedSignatureUse(event.target.checked)}
            className="mt-1 h-4 w-4 accent-emerald-500"
          />
          <span className="text-xs sm:text-sm font-bold text-text-primary leading-snug">
            {t("contractSetup.agree2")}
          </span>
        </label>

        <ContractTermsLink className="px-1" />

        {/* 4-digit PIN Inputs */}
        <div className="grid gap-4 sm:grid-cols-2 pt-2">
          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-wider text-text-tertiary">
              {t("contractSetup.pinLabel")}
            </label>
            <div className="relative">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="••••"
                className="h-14 w-full rounded-2xl border border-border-button-default bg-background-secondary-default px-4 text-center text-2xl font-black tracking-[0.5em] text-text-primary outline-none focus:ring-2 focus:ring-emerald-500/30 transition-all"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-wider text-text-tertiary">
              {t("contractSetup.pinConfirmLabel")}
            </label>
            <div className="relative">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="••••"
                className="h-14 w-full rounded-2xl border border-border-button-default bg-background-secondary-default px-4 text-center text-2xl font-black tracking-[0.5em] text-text-primary outline-none focus:ring-2 focus:ring-emerald-500/30 transition-all"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs font-bold text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex h-13 sm:h-14 flex-1 items-center justify-center gap-2 rounded-full bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs sm:text-sm font-black uppercase tracking-wider shadow-xl hover:opacity-90 disabled:opacity-50 transition active:scale-[0.98] cursor-pointer"
          >
            {submitting ? (
              <div className="w-5 h-5 rounded-full border-2 border-white dark:border-zinc-950 border-t-transparent animate-spin" />
            ) : (
              <RiKeyLine className="w-4 h-4" />
            )}
            <span>{submitting ? t("contractSetup.saving") : success ? t("contractSetup.updateBtn") : t("contractSetup.setBtn")}</span>
          </button>

          {effectiveReturnTo ? (
            <button
              type="button"
              onClick={() => router.push(effectiveReturnTo)}
              className="flex h-13 sm:h-14 sm:w-56 items-center justify-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-zinc-950 text-xs font-black uppercase tracking-wider transition active:scale-[0.98] cursor-pointer"
            >
              <span>{t("contractSetup.returnContract")}</span>
              <RiArrowRightLine className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => router.push(dashboardHref)}
              className="flex h-13 sm:h-14 sm:w-48 items-center justify-center rounded-full border border-border-button-default bg-background-secondary-default text-text-primary hover:bg-background-secondary-hover text-xs font-black uppercase tracking-wider transition active:scale-[0.98] cursor-pointer"
            >
              {t("contractSetup.dashboardBtn")}
            </button>
          )}
        </div>
      </form>
        </>
      )}
    </div>
  );
}
