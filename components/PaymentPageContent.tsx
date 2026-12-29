"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  RiArrowLeftSLine,
  RiCheckDoubleLine,
  RiShieldCheckFill,
  RiBankCardLine,
  RiPrinterLine,
  RiRefreshLine,
  RiExternalLinkLine,
  RiSparklingFill,
  RiFileTextLine,
  RiInformationLine,
  RiCheckboxCircleFill,
  RiLock2Fill,
  RiUploadCloud2Line,
  RiAlertLine,
  RiTimeLine,
} from "@remixicon/react";
import { getPaymentReceiptHref } from "@/lib/config";
import { useLanguage } from "@/context/LanguageContext";
import ProgressTimeline, { moneyStateIndex } from "@/components/uiux/ProgressTimeline";

/* ── 1. draw-svg Skill: Telebirr Brand Badge Emblem ── */
function TelebirrBadgeSvg({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect width="32" height="32" rx="8" fill="#0072bc" />
      <path
        d="M8 10 H24 V14 H18 V24 H14 V14 H8 Z"
        fill="#ffffff"
      />
      <circle cx="23" cy="9" r="3" fill="#ffcb05" />
    </svg>
  );
}

/* ── 2. draw-svg Skill: CBE Birr Brand Badge Emblem ── */
function CbeBirrBadgeSvg({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect width="32" height="32" rx="8" fill="#4a154b" />
      <path
        d="M10 8 H22 C23.1 8 24 8.9 24 10 V22 C24 23.1 23.1 24 22 24 H10 C8.9 24 8 23.1 8 22 V10 C8 8.9 8.9 8 10 8 Z"
        stroke="#f2a900"
        strokeWidth="2"
      />
      <path d="M13 13 H19 M13 16 H18 M13 19 H19" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/* ── 3. draw-svg Skill: Chapa Verified Gateway Biometric Seal ── */
function ChapaVerifiedGatewaySvg({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <circle cx="16" cy="16" r="14" fill="#059669" fillOpacity="0.15" stroke="#10b981" strokeWidth="1.5" />
      <path
        d="M10 16.5 L14 20.5 L22 12.5"
        stroke="#10b981"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type Step = "ready" | "processing" | "awaiting" | "confirmed" | "paid";

export interface LatestPaymentVerification {
  id: string;
  submittedTxRef: string;
  paymentChannel: string;
  receiptFileName: string;
  status: string;
  adminNote: string | null;
  createdAt: string;
}

export interface PaymentPageContentProps {
  jobId: string;
  contractId: string;
  jobTitle: string;
  workerName: string;
  workerAvatar: string | null;
  workerVerified: boolean;
  amount: number;
  commissionAmount: number;
  netAmount: number;
  commissionRate: number;
  paymentStatus: string;
  chapaStatus?: string | null;
  alreadyPaid: boolean;
  paymentId?: string | null;
  existingTxRef?: string;
  existingChapaReference?: string | null;
  latestVerification?: LatestPaymentVerification | null;
  isDemoMode?: boolean;
}

const PAYMENT_METHODS = [
  { id: "telebirr", name: "Telebirr", icon: TelebirrBadgeSvg, descKey: "pay.method.telebirrDesc" as const },
  { id: "cbe_birr", name: "CBE Birr", icon: CbeBirrBadgeSvg, descKey: "pay.method.cbeDesc" as const },
];

const POLL_INTERVAL_MS = 3000;
const VERIFY_FALLBACK_AFTER_POLLS = 4;

function formatMoney(value: number | string | undefined | null) {
  const num = Number(value || 0);
  return `${Math.round(Number.isFinite(num) ? num : 0).toLocaleString()} ETB`;
}

async function readPaymentResponse(res: Response) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(res.ok ? "Payment response was invalid." : `Payment request failed (${res.status}).`);
  }
}

function openCheckoutUrl(checkoutUrl: string) {
  const checkoutWindow = window.open(checkoutUrl, "_blank", "noopener,noreferrer");
  if (!checkoutWindow) {
    window.location.href = checkoutUrl;
  }
}

export default function PaymentPageContent({
  jobId,
  contractId,
  jobTitle,
  workerName,
  workerAvatar,
  workerVerified,
  amount,
  commissionAmount,
  netAmount,
  commissionRate,
  paymentStatus,
  chapaStatus,
  alreadyPaid,
  paymentId,
  existingTxRef,
  existingChapaReference,
  latestVerification = null,
  isDemoMode = false,
}: PaymentPageContentProps) {
  const { t, tEnum } = useLanguage();
  const router = useRouter();
  const hasPendingVerification = !alreadyPaid && paymentStatus === "held" && !!existingTxRef;
  const [step, setStep] = useState<Step>(alreadyPaid ? "paid" : hasPendingVerification ? "awaiting" : "ready");
  const [selectedMethod, setSelectedMethod] = useState(PAYMENT_METHODS[0].id);
  const [txRef, setTxRef] = useState(existingTxRef ?? (isDemoMode ? "DS-DEMO-TX-77821" : ""));
  const [error, setError] = useState<string | null>(null);
  const [pollCount, setPollCount] = useState(0);

  // Manual payment verification fallback (Transaction ID + Receipt Screenshot)
  const [verification, setVerification] = useState<LatestPaymentVerification | null>(latestVerification);
  const [showManualVerify, setShowManualVerify] = useState(Boolean(latestVerification));
  const [manualTxRef, setManualTxRef] = useState(latestVerification?.submittedTxRef || existingTxRef || "");
  const [manualChannel, setManualChannel] = useState<"chapa" | "telebirr" | "cbe_birr" | "bank_transfer">(
    (latestVerification?.paymentChannel as "chapa" | "telebirr" | "cbe_birr" | "bank_transfer") || "chapa",
  );
  const [manualNote, setManualNote] = useState("");
  const [receiptUpload, setReceiptUpload] = useState<{
    url: string;
    fileName: string;
    mimeType: string;
  } | null>(null);
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false);
  const [isSubmittingVerification, setIsSubmittingVerification] = useState(false);
  const [manualVerifyError, setManualVerifyError] = useState<string | null>(null);
  const [manualVerifySuccess, setManualVerifySuccess] = useState<string | null>(null);
  const [confirmedData, setConfirmedData] = useState<{
    paymentId: string;
    chapaReference: string | null;
    breakdown: { amount: number; commissionAmount: number; netAmount: number };
  } | null>(
    alreadyPaid
      ? {
        paymentId: paymentId || "PAY-CONFIRMED",
        chapaReference: existingChapaReference ?? null,
        breakdown: { amount, commissionAmount, netAmount },
      }
      : null
  );

  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const verifyingRef = useRef(false);

  const isProcessing = step === "processing";
  const feePercent = Math.round(commissionRate * 100);

  const stopPolling = () => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  };

  const completePaymentFromResponse = useCallback(
    (data: {
      paymentId?: string;
      payment_id?: string;
      chapaReference?: string | null;
      breakdown?: { amount: number; commissionAmount: number; netAmount: number };
    }) => {
      stopPolling();
      setConfirmedData({
        paymentId: data.paymentId || data.payment_id || "",
        chapaReference: data.chapaReference ?? null,
        breakdown: data.breakdown || { amount, commissionAmount, netAmount },
      });
      setStep("confirmed");
      setError(null);
    },
    [amount, commissionAmount, netAmount]
  );

  const verifyPaymentWithProvider = useCallback(
    async ({ silent = false } = {}) => {
      if (isDemoMode) {
        completePaymentFromResponse({
          paymentId: "DEMO-PAY-RELEASED-99",
          chapaReference: txRef || "DS-DEMO-CHAPA-REF",
          breakdown: { amount, commissionAmount, netAmount },
        });
        return true;
      }

      if (!txRef || verifyingRef.current) return false;
      verifyingRef.current = true;

      try {
        const res = await fetch("/api/payments/chapa", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId, txRef }),
        });
        const data = (await readPaymentResponse(res)) as {
          success?: boolean;
          status?: string;
          error?: string;
          message?: string;
          paymentId?: string;
          payment_id?: string;
          chapaReference?: string | null;
          breakdown?: { amount: number; commissionAmount: number; netAmount: number };
        };

        if (res.ok && (data.status === "released" || data.success)) {
          completePaymentFromResponse(data);
          return true;
        }

        if (!silent) {
          setError(
            data.error ||
            data.message ||
            "Payment not confirmed yet. Please complete the payment in the Chapa tab, then try again."
          );
        }
        return false;
      } catch {
        if (!silent) setError("Could not check payment status. Please try again.");
        return false;
      } finally {
        verifyingRef.current = false;
      }
    },
    [amount, commissionAmount, completePaymentFromResponse, isDemoMode, jobId, netAmount, txRef]
  );

  useEffect(() => {
    if (step !== "awaiting" || !txRef || isDemoMode) return;

    let attempts = 0;
    pollingRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/payments/status?txRef=${encodeURIComponent(txRef)}`);
        attempts += 1;
        setPollCount(attempts);

        if (!res.ok) {
          if (attempts >= VERIFY_FALLBACK_AFTER_POLLS && attempts % VERIFY_FALLBACK_AFTER_POLLS === 0) {
            await verifyPaymentWithProvider({ silent: true });
          }
          return;
        }

        const data = await res.json();
        if (data.status === "released") {
          completePaymentFromResponse(data);
          return;
        }

        if (attempts >= VERIFY_FALLBACK_AFTER_POLLS && attempts % VERIFY_FALLBACK_AFTER_POLLS === 0) {
          await verifyPaymentWithProvider({ silent: true });
        }
      } catch {
        // silently retry
      }
    }, POLL_INTERVAL_MS);

    return stopPolling;
  }, [completePaymentFromResponse, isDemoMode, step, txRef, verifyPaymentWithProvider]);

  useEffect(() => () => stopPolling(), []);

  const handlePay = async () => {
    if (isProcessing) return;
    setStep("processing");
    setError(null);
    setPollCount(0);

    if (isDemoMode) {
      setTimeout(() => {
        setTxRef("DEMO-CHAPA-TX-88219");
        setStep("awaiting");
      }, 700);
      return;
    }

    try {
      const initRes = await fetch("/api/payments/chapa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, method: selectedMethod }),
      });
      const initData = (await readPaymentResponse(initRes)) as {
        error?: string;
        txRef?: string;
        checkoutUrl?: string;
      };
      if (!initRes.ok && initRes.status === 409 && initData.txRef) {
        setTxRef(initData.txRef);
        setPollCount(0);
        setStep("awaiting");
        setError(initData.error || "A payment is already pending verification. Complete it in Chapa, then check status here.");
        if (initData.checkoutUrl) openCheckoutUrl(initData.checkoutUrl);
        return;
      }
      if (!initRes.ok) throw new Error(initData.error || "Payment initiation failed");
      if (!initData.txRef) throw new Error("Payment initiation did not return a transaction reference.");
      if (!initData.checkoutUrl) throw new Error("Chapa did not return a checkout URL.");

      const ref = initData.txRef;
      setTxRef(ref);
      setStep("awaiting");

      openCheckoutUrl(initData.checkoutUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
      setStep("ready");
    }
  };

  const handleManualVerify = async () => {
    await verifyPaymentWithProvider();
  };

  const handleReceiptFileUpload = async (file: File | null) => {
    if (!file) return;
    setManualVerifyError(null);
    setManualVerifySuccess(null);
    if (isDemoMode) {
      setReceiptUpload({
        url: "https://res.cloudinary.com/demo/image/authenticated/demo-receipt.png",
        fileName: file.name,
        mimeType: file.type || "image/png",
      });
      return;
    }

    setIsUploadingReceipt(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/private-upload", {
        method: "POST",
        body: formData,
      });
      const data = await readPaymentResponse(res) as {
        url?: string;
        fileName?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Failed to upload receipt screenshot.");
      }
      setReceiptUpload({
        url: data.url,
        fileName: data.fileName || file.name,
        mimeType: data.mimeType || file.type || "image/png",
      });
    } catch (err) {
      setManualVerifyError(err instanceof Error ? err.message : "Could not upload receipt file.");
    } finally {
      setIsUploadingReceipt(false);
    }
  };

  const handleSubmitManualVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualVerifyError(null);
    setManualVerifySuccess(null);

    const cleanedTxRef = manualTxRef.trim().replace(/[^A-Za-z0-9._:/-]/g, "");
    if (cleanedTxRef.length < 4) {
      setManualVerifyError("Enter a valid Transaction ID (at least 4 characters).");
      return;
    }
    if (!receiptUpload?.url) {
      setManualVerifyError("Please upload a screenshot or PDF of your payment receipt.");
      return;
    }

    if (isDemoMode) {
      setVerification({
        id: "DEMO-VERIF-01",
        submittedTxRef: cleanedTxRef,
        paymentChannel: manualChannel,
        receiptFileName: receiptUpload.fileName,
        status: "pending",
        adminNote: null,
        createdAt: new Date().toISOString(),
      });
      setManualVerifySuccess("Payment verification submitted (Preview Mode).");
      return;
    }

    setIsSubmittingVerification(true);
    try {
      const res = await fetch("/api/payments/verifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId,
          submittedTxRef: cleanedTxRef,
          paymentChannel: manualChannel,
          receiptFileUrl: receiptUpload.url,
          receiptFileName: receiptUpload.fileName,
          receiptMimeType: receiptUpload.mimeType,
          clientNote: manualNote.trim() || undefined,
        }),
      });
      const data = (await readPaymentResponse(res)) as {
        success?: boolean;
        verification?: LatestPaymentVerification;
        error?: string;
      };
      if (!res.ok || !data.verification) {
        throw new Error(data.error || "Unable to submit payment verification.");
      }
      setVerification(data.verification);
      setReceiptUpload(null);
      setManualNote("");
      setManualVerifySuccess("Your Transaction ID and receipt have been sent to our Payment Admin for verification.");
    } catch (err) {
      setManualVerifyError(err instanceof Error ? err.message : "Unable to submit payment verification.");
    } finally {
      setIsSubmittingVerification(false);
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-background-primary-default text-text-primary pb-12 sm:pb-14 font-['Inter',system-ui,sans-serif]">
      {/* ── Demo / Preview Interactive Mode Banner ── */}
      {isDemoMode && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-400">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 font-bold">
            <div className="flex items-center gap-2 min-w-0">
              <RiSparklingFill className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="truncate">{t("pay.previewBanner")}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStep("ready")}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${step === "ready" ? "bg-amber-500 text-black" : "bg-black/10 dark:bg-white/10"}`}
              >
                {t("pay.stepReady")}
              </button>
              <button
                type="button"
                onClick={() => setStep("awaiting")}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${step === "awaiting" ? "bg-amber-500 text-black" : "bg-black/10 dark:bg-white/10"}`}
              >
                {t("pay.stepAwaiting")}
              </button>
              <button
                type="button"
                onClick={() => {
                  completePaymentFromResponse({
                    paymentId: "DEMO-PAY-ID",
                    chapaReference: "DS-DEMO-CHAPA-RECEIPT",
                    breakdown: { amount, commissionAmount, netAmount },
                  });
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${step === "confirmed" ? "bg-amber-500 text-black" : "bg-black/10 dark:bg-white/10"}`}
              >
                {t("pay.stepConfirmed")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Top Header ── */}
      <header className="sticky top-0 z-30 border-b border-border-button-default bg-background-primary-default/95 backdrop-blur-md px-3 sm:px-4">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 sm:gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => router.back()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-border-button-default bg-background-secondary-default hover:bg-background-secondary-hover text-text-primary shadow-xs transition active:scale-95 cursor-pointer"
              aria-label={t("pay.goBack")}
            >
              <RiArrowLeftSLine className="w-6 h-6" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-sm sm:text-base font-black tracking-tight text-text-primary">{t("pay.completePayment")}</h1>
              <p className="truncate text-xs text-text-tertiary">{jobTitle}</p>
            </div>
          </div>

          {/* Status Badge */}
          <span
            className={`shrink-0 whitespace-nowrap rounded-full px-2.5 sm:px-3.5 py-1 text-[10px] sm:text-[11px] font-black uppercase tracking-wider border ${step === "paid" || step === "confirmed"
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                : step === "awaiting" || hasPendingVerification
                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                  : "bg-background-secondary-default text-text-secondary border-border-button-default"
              }`}
          >
            {step === "paid" || step === "confirmed"
              ? t("pay.badge.released")
              : step === "awaiting" || hasPendingVerification
                ? t("pay.badge.pendingVerification")
                : paymentStatus === "held"
                  ? t("pay.badge.initiated")
                  : t("pay.badge.readyToPay")}
          </span>
        </div>
      </header>

      {/* ── Main Container: 2-Col Desktop / 1-Col Mobile ── */}
      <main className="mx-auto grid max-w-5xl gap-5 sm:gap-6 px-3 sm:px-4 py-5 sm:py-8 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
        {/* Main Section */}
        <section className="min-w-0 w-full space-y-5 sm:space-y-6 rounded-3xl sm:rounded-[2rem] border border-border-button-default bg-background-primary-default p-4 sm:p-8 shadow-sm">
          {(() => {
            const money = moneyStateIndex(
              step === "paid" || step === "confirmed"
                ? "released"
                : step === "awaiting" || hasPendingVerification
                  ? "pending_verification"
                  : paymentStatus
            );
            return (
              <div className="rounded-2xl border border-border-button-default bg-background-secondary-default/60 p-4">
                <ProgressTimeline
                  ariaLabel={t("uiux.money.held")}
                  tone={money.tone}
                  current={money.index}
                  steps={[
                    { id: "agreed", label: t("uiux.money.agreed") },
                    { id: "held", label: t("uiux.money.held"), hint: t("uiux.money.heldHint") },
                    { id: "progress", label: t("uiux.money.inProgress") },
                    {
                      id: "confirm",
                      label: t("uiux.money.confirm"),
                      hint: money.tone === "danger" ? t("uiux.money.disputedHint") : t("uiux.money.confirmHint"),
                    },
                    { id: "released", label: t("uiux.money.released") },
                  ]}
                />
              </div>
            );
          })()}
          {/* Worker Identity Card */}
          <div className="flex items-center gap-4">
            <div className="relative h-14 w-14 sm:h-16 sm:w-16 shrink-0 rounded-2xl overflow-hidden border border-border-button-default bg-background-secondary-default flex items-center justify-center shadow-xs">
              {workerAvatar ? (
                <img src={workerAvatar} alt={workerName} className="h-full w-full object-cover" />
              ) : (
                <span className="text-xl font-black text-text-primary">{workerName?.[0] ?? "W"}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-base font-black text-text-primary">{workerName}</p>
                {workerVerified && (
                  <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-500">
                    <RiShieldCheckFill className="w-4 h-4" />
                  </span>
                )}
              </div>
              <p className="text-xs text-text-tertiary mt-0.5 font-medium">
                {t("pay.verifiedArtisanSubtitle")}
              </p>
            </div>
          </div>

          {/* Transparent Payment Breakdown */}
          <div className="grid gap-3 border-t border-border-button-default/70 pt-5">
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="text-text-secondary font-medium">{t("pay.jobTotal")}</span>
              <span className="font-extrabold text-text-primary tabular-nums shrink-0">{formatMoney(amount)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="text-text-secondary font-medium">{t("pay.platformFee", { percent: feePercent })}</span>
              <span className="font-semibold text-text-tertiary tabular-nums shrink-0">{formatMoney(commissionAmount)}</span>
            </div>

            {/* Worker Net Payout Card */}
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-background-secondary-default p-3.5 sm:p-4 border border-border-button-default mt-1">
              <div className="min-w-0">
                <span className="font-black text-text-primary block text-sm">{t("pay.artisanNet")}</span>
                <span className="text-[11px] text-text-tertiary">{t("pay.splitSettlement")}</span>
              </div>
              <span className="text-lg sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                {formatMoney(netAmount)}
              </span>
            </div>
          </div>

          {/* Payment Provider Selector — only when ready */}
          {(step === "ready" || step === "processing") && (
            <div className="space-y-3 border-t border-border-button-default/70 pt-5">
              <p className="text-[11px] font-black uppercase tracking-wider text-text-tertiary">
                {t("pay.selectMethod")}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PAYMENT_METHODS.map((method) => {
                  const Icon = method.icon;
                  const isSelected = selectedMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setSelectedMethod(method.id)}
                      className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all active:scale-[0.99] cursor-pointer ${isSelected
                          ? "border-emerald-500 bg-emerald-500/10 text-text-primary shadow-sm ring-1 ring-emerald-500"
                          : "border-border-button-default bg-background-secondary-default hover:bg-background-secondary-hover text-text-secondary"
                        }`}
                    >
                      <Icon className="w-8 h-8 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-xs sm:text-sm text-text-primary leading-tight">{method.name}</p>
                        <p className="text-[10px] text-text-tertiary truncate mt-0.5">{t(method.descKey)}</p>
                      </div>
                      {isSelected && (
                        <RiCheckboxCircleFill className="w-5 h-5 text-emerald-500 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* "Awaiting" Screen with polling animation */}
          {step === "awaiting" && (
            <div className="space-y-4 border-t border-border-button-default/70 pt-5">
              <div className="flex flex-col items-center gap-3 rounded-2xl bg-background-secondary-default border border-border-button-default px-5 py-7 text-center">
                <div className="w-12 h-12 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin" />
                <p className="text-base font-black text-text-primary">{t("pay.waitingTitle")}</p>
                <p className="text-xs leading-relaxed text-text-secondary max-w-sm">
                  {t("pay.waitingDesc")}
                </p>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                  {t("pay.statusChecked", { count: pollCount })}
                </p>
              </div>

              <button
                type="button"
                onClick={handleManualVerify}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border-button-default bg-background-secondary-default hover:bg-background-secondary-hover text-xs sm:text-sm font-black uppercase tracking-wider text-text-primary transition active:scale-[0.98] cursor-pointer"
              >
                <RiRefreshLine className="w-4 h-4" />
                <span>{t("pay.verifyNow")}</span>
              </button>
            </div>
          )}

          {/* Confirmed Screen */}
          {step === "confirmed" && confirmedData && (
            <div className="space-y-4 border-t border-border-button-default/70 pt-5">
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-6 text-center">
                <RiCheckboxCircleFill className="w-12 h-12 text-emerald-500" />
                <p className="text-base font-black text-emerald-600 dark:text-emerald-400">{t("pay.confirmedTitle")}</p>
                <p className="text-xs text-text-secondary">
                  {t("pay.confirmedDesc")}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                {(() => {
                  const receiptHref = getPaymentReceiptHref({
                    paymentId: confirmedData.paymentId || paymentId,
                    chapaReference: confirmedData.chapaReference || existingChapaReference,
                  });
                  if (!receiptHref) return null;
                  return (
                    <a
                      href={receiptHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-border-button-default bg-background-secondary-default text-xs sm:text-sm font-bold uppercase tracking-wider text-text-primary hover:bg-background-secondary-hover transition active:scale-[0.98]"
                    >
                      <RiFileTextLine className="w-4 h-4 text-emerald-500" />
                      <span>{t("pay.officialChapaReceipt")}</span>
                      <RiExternalLinkLine className="w-3.5 h-3.5 text-text-tertiary" />
                    </a>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => router.push("/client/contracts")}
                  className="flex h-12 flex-1 items-center justify-center rounded-full bg-zinc-950 dark:bg-zinc-100 px-5 text-xs sm:text-sm font-black uppercase tracking-wider text-white dark:text-zinc-950 hover:opacity-90 transition active:scale-[0.98] cursor-pointer"
                >
                  {t("pay.viewContracts")}
                </button>
              </div>
            </div>
          )}

          {/* Already-paid Screen */}
          {step === "paid" && (
            <div className="flex flex-col gap-3 border-t border-border-button-default/70 pt-5 sm:flex-row">
              {(() => {
                const receiptHref = getPaymentReceiptHref({
                  paymentId: confirmedData?.paymentId || paymentId,
                  chapaReference: confirmedData?.chapaReference || existingChapaReference,
                });
                if (!receiptHref) return null;
                return (
                  <a
                    href={receiptHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-border-button-default bg-background-secondary-default text-xs font-bold uppercase tracking-wider text-text-primary hover:bg-background-secondary-hover transition active:scale-[0.98]"
                  >
                    <RiFileTextLine className="w-4 h-4 text-emerald-500" />
                    <span>{t("pay.officialReceipt")}</span>
                    <RiExternalLinkLine className="w-3.5 h-3.5 text-text-tertiary" />
                  </a>
                );
              })()}
              <button
                type="button"
                onClick={() => window.print()}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-border-button-default bg-background-secondary-default text-xs font-bold uppercase tracking-wider text-text-primary hover:bg-background-secondary-hover transition active:scale-[0.98] cursor-pointer"
              >
                <RiPrinterLine className="w-4 h-4" />
                <span>{t("pay.printBreakdown")}</span>
              </button>
              <button
                type="button"
                onClick={() => router.push("/client/contracts")}
                className="flex h-12 flex-1 items-center justify-center rounded-full bg-zinc-950 dark:bg-zinc-100 px-5 text-xs font-black uppercase tracking-wider text-white dark:text-zinc-950 hover:opacity-90 transition active:scale-[0.98] cursor-pointer"
              >
                {t("pay.contractsHub")}
              </button>
            </div>
          )}

          {/* Error Notice */}
          {error && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs sm:text-sm font-bold text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Pay Primary Button */}
          {(step === "ready" || step === "processing") && (
            <div className="border-t border-border-button-default/70 pt-5">
              <button
                type="button"
                onClick={handlePay}
                disabled={isProcessing}
                className="flex h-13 md:h-14 w-full items-center justify-center gap-2 rounded-full bg-zinc-950 dark:bg-zinc-100 px-6 text-sm sm:text-base font-black tracking-tight text-white dark:text-zinc-950 shadow-xl hover:opacity-90 disabled:opacity-50 transition active:scale-[0.98] cursor-pointer"
              >
                {isProcessing ? (
                  <div className="w-5 h-5 rounded-full border-2 border-white dark:border-zinc-950 border-t-transparent animate-spin" />
                ) : (
                  <RiBankCardLine className="w-5 h-5" />
                )}
                <span>{isProcessing ? t("pay.connecting") : t("pay.payWith", { amount: formatMoney(amount), method: selectedMethod === "telebirr" ? "Telebirr" : "CBE Birr" })}</span>
              </button>
            </div>
          )}

          {/* Fallback Manual Payment Verification (Transaction ID + Receipt Screenshot) */}
          {step !== "paid" && step !== "confirmed" && (
            <div id="manual-verification" className="border-t border-border-button-default/70 pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-text-primary">
                    Chapa failed or already paid? Verify with Transaction ID & Receipt
                  </p>
                  <p className="text-[11px] text-text-tertiary mt-0.5">
                    Send your payment transaction reference and receipt screenshot for Payment Admin verification.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowManualVerify((v) => !v)}
                  className="shrink-0 rounded-full border border-border-button-default bg-background-secondary-default hover:bg-background-secondary-hover px-3.5 py-1.5 text-xs font-bold text-text-primary transition cursor-pointer"
                >
                  {showManualVerify ? "Hide Form" : "Submit Receipt"}
                </button>
              </div>

              {verification && (
                <div
                  className={`rounded-2xl border p-4 text-xs space-y-1.5 ${
                    verification.status === "approved"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                      : verification.status === "rejected"
                        ? "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      {verification.status === "approved" ? (
                        <RiCheckboxCircleFill className="w-4 h-4" />
                      ) : verification.status === "rejected" ? (
                        <RiAlertLine className="w-4 h-4" />
                      ) : (
                        <RiTimeLine className="w-4 h-4" />
                      )}
                      {verification.status === "approved"
                        ? "Payment Verified by Payment Admin"
                        : verification.status === "rejected"
                          ? "Verification Needs Resubmission"
                          : "Receipt Submitted — Under Payment Admin Review"}
                    </span>
                    <span className="font-mono text-[11px]">{verification.submittedTxRef}</span>
                  </div>
                  <p className="text-[11px] opacity-90">
                    Receipt: {verification.receiptFileName} • Channel: {verification.paymentChannel.toUpperCase()}
                    {verification.id !== "DEMO-VERIF-01" && (
                      <>
                        {" · "}
                        <a
                          href={`/api/payments/verifications/${verification.id}/receipt`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline font-semibold"
                        >
                          View Uploaded Receipt
                        </a>
                      </>
                    )}
                  </p>
                  {verification.adminNote && (
                    <p className="text-[11px] font-semibold pt-1">
                      Admin note: {verification.adminNote}
                    </p>
                  )}
                </div>
              )}

              {(showManualVerify || Boolean(error)) && verification?.status !== "pending" && verification?.status !== "approved" && (
                <form
                  onSubmit={handleSubmitManualVerification}
                  className="rounded-2xl border border-border-button-default bg-background-secondary-default/70 p-4 space-y-3.5"
                >
                  {manualVerifyError && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400">
                      {manualVerifyError}
                    </div>
                  )}
                  {manualVerifySuccess && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {manualVerifySuccess}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-black uppercase tracking-wider text-text-tertiary">
                        Payment Channel
                      </label>
                      <select
                        value={manualChannel}
                        onChange={(e) => setManualChannel(e.target.value as typeof manualChannel)}
                        className="h-11 w-full rounded-xl border border-border-button-default bg-background-primary-default px-3 text-xs font-bold text-text-primary outline-none focus:border-emerald-500"
                      >
                        <option value="chapa">Chapa</option>
                        <option value="telebirr">Telebirr</option>
                        <option value="cbe_birr">CBE Birr</option>
                        <option value="bank_transfer">Bank Transfer</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-black uppercase tracking-wider text-text-tertiary">
                        Transaction ID / Reference *
                      </label>
                      <input
                        type="text"
                        required
                        value={manualTxRef}
                        onChange={(e) => setManualTxRef(e.target.value.replace(/[^A-Za-z0-9._:/-]/g, "").slice(0, 120))}
                        placeholder="e.g. DIRESKILL-... or BKL928174"
                        className="h-11 w-full rounded-xl border border-border-button-default bg-background-primary-default px-3 font-mono text-xs font-bold text-text-primary outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-text-tertiary">
                      Receipt Screenshot (PNG, JPG, WEBP, or PDF) *
                    </label>
                    <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border-button-default bg-background-primary-default px-4 py-3 text-center hover:border-emerald-500/60 transition">
                      <input
                        type="file"
                        className="hidden"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={(e) => {
                          void handleReceiptFileUpload(e.target.files?.[0] || null);
                          e.target.value = "";
                        }}
                      />
                      <RiUploadCloud2Line className="w-5 h-5 text-emerald-500" />
                      <span className="text-xs font-bold text-text-primary">
                        {isUploadingReceipt
                          ? "Uploading receipt securely..."
                          : receiptUpload
                            ? `Attached: ${receiptUpload.fileName}`
                            : "Click to upload transaction receipt screenshot"}
                      </span>
                      <span className="text-[10px] text-text-tertiary">Private encrypted upload • Max 10 MB</span>
                    </label>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-text-tertiary">
                      Additional Details (Optional)
                    </label>
                    <input
                      type="text"
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value.slice(0, 500))}
                      placeholder="Time paid, payer phone, or Chapa error message"
                      className="h-10 w-full rounded-xl border border-border-button-default bg-background-primary-default px-3 text-xs text-text-primary outline-none focus:border-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingVerification || isUploadingReceipt || !receiptUpload}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50 transition cursor-pointer"
                  >
                    {isSubmittingVerification ? "Submitting for Review..." : "Send Receipt for Payment Verification"}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>

        {/* Aside Sidebar: Milestone Protection & Chapa Verification */}
        <aside className="min-w-0 w-full space-y-5 rounded-3xl sm:rounded-[2rem] border border-border-button-default bg-background-primary-default p-4 sm:p-6 shadow-sm lg:sticky lg:top-24">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-text-tertiary">{t("pay.protectionTitle")}</p>
            <p className="mt-1 text-base font-black text-text-primary">
              {step === "paid" || step === "confirmed"
                ? t("pay.protection.paid")
                : step === "awaiting"
                  ? t("pay.protection.pending")
                  : paymentStatus === "held"
                    ? t("pay.protection.initiated")
                    : t("pay.protection.ready")}
            </p>
          </div>

          <div className="space-y-2.5 border-t border-border-button-default/70 pt-4 text-xs">
            <div className="flex items-center justify-between gap-3 min-w-0">
              <span className="text-text-secondary shrink-0">{t("pay.contractId")}</span>
              <span className="min-w-0 truncate font-mono font-bold text-text-primary text-end">{contractId}</span>
            </div>
            {txRef && (
              <div className="flex items-center justify-between gap-3 min-w-0">
                <span className="text-text-secondary shrink-0">{t("pay.chapaRef")}</span>
                <span className="min-w-0 truncate font-mono font-bold text-emerald-600 dark:text-emerald-400 text-end">{txRef}</span>
              </div>
            )}
            {chapaStatus && (
              <div className="flex items-center justify-between gap-3 min-w-0">
                <span className="text-text-secondary shrink-0">{t("pay.verificationStatus")}</span>
                <span className="min-w-0 truncate font-bold capitalize text-text-primary text-end">
                  {tEnum("enum.status", chapaStatus)}
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-border-button-default/70 pt-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
              <ChapaVerifiedGatewaySvg className="w-4 h-4 shrink-0" />
              <span>{t("pay.milestoneProtection")}</span>
            </div>
            <p className="text-xs leading-relaxed text-text-secondary">
              {t("pay.protectionDesc")}
            </p>
          </div>

          {step === "awaiting" && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs leading-relaxed text-emerald-700 dark:text-emerald-400 font-medium">
              {t("pay.awaitingTabNote")}
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
