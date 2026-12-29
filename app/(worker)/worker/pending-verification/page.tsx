"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import VerificationResubmitForm from "@/components/worker/VerificationResubmitForm";
import { getProfileData } from "@/lib/actions/profile";
import { getNotifications } from "@/lib/actions/notifications";
import { useLanguage } from "@/context/LanguageContext";
import { handleAppSignOut } from "@/lib/auth/sign-out-client";
import {
  RiTimeLine,
  RiAlertLine,
  RiCheckDoubleLine,
  RiLogoutBoxRLine,
} from "@remixicon/react";
import { cx } from "@/utils/cx";
import ProgressTimeline from "@/components/uiux/ProgressTimeline";

export default function PendingVerificationPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isDemo = searchParams.get("demo") === "1" || searchParams.get("preview") === "1";
  const { t, tSafe } = useLanguage();

  const [worker, setWorker] = useState<any>(null);
  const [loading, setLoading] = useState(!isDemo);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [simulatedStatus, setSimulatedStatus] = useState<string>("pending");
  const [reminderNotice, setReminderNotice] = useState<{ title: string; body: string } | null>(null);

  useEffect(() => {
    if (isDemo) {
      setWorker({
        id: "demo-worker",
        email: "worker.demo@direskill.com",
        full_name: "Tadesse Hailu",
        verification_status: "pending",
        has_fayda_doc: true,
        verification_reason: "Fayda National ID verification in progress with automated OCR check.",
      });
      setLoading(false);
      return;
    }

    getProfileData()
      .then((data) => {
        if (!data || data.role !== "worker") {
          router.replace("/login");
        } else if (
          !data.is_suspended &&
          data.verification_status === "approved" &&
          data.is_verified &&
          data.identity_complete !== false
        ) {
          // If approved and not in explicit preview, load dashboard
          router.replace("/worker/dashboard");
        } else {
          setWorker(data);
          setSimulatedStatus(data.is_suspended ? "suspended" : data.verification_status || "pending");
          setLoading(false);
          getNotifications()
            .then((rows: any[]) => {
              const latest = (rows || []).find(
                (n) => n?.type === "identity_verification_required" && !n?.is_read,
              );
              if (latest) {
                setReminderNotice({ title: String(latest.title), body: String(latest.body) });
              }
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        console.error("Failed to load worker profile:", err);
        setLoadError("Unable to load your verification status right now. Please refresh this page.");
        setLoading(false);
      });
  }, [router, isDemo]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-text-primary">
        <div className="flex flex-col items-center gap-3">
          <div className="size-10 border-4 border-accent-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-caption-1-semibold text-text-secondary animate-pulse">
            {t("pending.verifying")}
          </p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-md py-16 text-center space-y-4">
        <p className="text-body-medium text-text-secondary">{loadError}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center justify-center rounded-full bg-accent-600 px-6 py-3 text-caption-1-semibold font-bold text-white hover:bg-accent-700 transition cursor-pointer"
        >
          Refresh Page
        </button>
      </div>
    );
  }

  const accountState = isDemo ? simulatedStatus : worker?.is_suspended ? "suspended" : String(worker?.verification_status || "pending");
  const isRejected = accountState === "rejected";
  const isResubmissionRequested = accountState === "resubmission_requested";
  const isSuspended = accountState === "suspended";
  const isRevoked = accountState === "revoked";
  const isIncomplete = accountState === "incomplete";
  const isApproved = accountState === "approved";
  const canReverify = isRejected || isResubmissionRequested || isRevoked || isIncomplete;
  const needsAttention = canReverify || isSuspended;

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-20 pt-4 px-2">
        {/* ── stageshow Skill: Verification State Switcher Bar (demo preview only) ── */}
        {isDemo && (
        <div className="rounded-3xl border border-accent-500/30 bg-accent-500/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-accent-500 animate-ping" />
              <span className="text-caption-1-semibold font-bold uppercase tracking-wider text-accent-700 dark:text-accent-300">
                stageshow Verification Inspector
              </span>
            </div>
            <span className="text-caption-2 text-text-tertiary">
              {t("pending.demoToggleHint")}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: "pending", label: t("pending.demo.pending") },
              { id: "rejected", label: t("pending.demo.rejected") },
              { id: "suspended", label: t("pending.demo.suspended") },
              { id: "approved", label: t("worker.verification.approved_active") || "Approved (Active)" },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSimulatedStatus(st.id)}
                className={cx(
                  "rounded-2xl border px-3 py-2 text-caption-1-semibold font-bold transition text-center",
                  accountState === st.id
                    ? "border-accent-500 bg-background-primary-default text-text-primary shadow-2xs"
                    : "border-border-button-default bg-background-secondary-default text-text-tertiary hover:text-text-primary"
                )}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
        )}

        {/* ── Main Verification Card ── */}
        {reminderNotice && !isApproved && (
          <div className="rounded-3xl border border-accent-500/30 bg-accent-500/10 p-4 flex items-start justify-between gap-3">
            <div className="space-y-0.5 text-start">
              <p className="text-caption-1-semibold text-text-primary">{reminderNotice.title}</p>
              <p className="text-caption-2 text-text-secondary">{reminderNotice.body}</p>
            </div>
            <Link
              href="/worker/notifications"
              className="shrink-0 rounded-full border border-border-button-default bg-background-primary-default px-3 py-1.5 text-caption-2-semibold text-text-primary hover:bg-background-secondary-hover transition"
            >
              {t("pending.demo.view")}
            </Link>
          </div>
        )}

        <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-5 sm:p-6 shadow-xs">
          <ProgressTimeline
            ariaLabel={t("uiux.verify.review")}
            tone={needsAttention ? "danger" : "default"}
            current={isApproved ? 2 : needsAttention ? 2 : 1}
            steps={[
              { id: "submitted", label: t("uiux.verify.submitted") },
              { id: "review", label: t("uiux.verify.review"), hint: t("uiux.verify.reviewHint") },
              { id: "decision", label: t("uiux.verify.decision") },
            ]}
          />
        </div>

        <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-7 sm:p-9 shadow-xs space-y-6 text-center">
          <div className="flex flex-col items-center space-y-4">
            <div
              className={cx(
                "size-18 rounded-3xl border flex items-center justify-center shadow-xs transition-colors",
                isApproved
                  ? "border-accent-500/30 bg-accent-500/10 text-accent-600"
                  : needsAttention
                  ? "border-chart-5/30 bg-chart-5/10 text-chart-5"
                  : "border-chart-4/30 bg-chart-4/10 text-chart-4"
              )}
            >
              {isApproved ? (
                <RiCheckDoubleLine className="size-9" />
              ) : needsAttention ? (
                <RiAlertLine className="size-9" />
              ) : (
                <RiTimeLine className="size-9 animate-pulse" />
              )}
            </div>

            <div className="space-y-1.5 max-w-md">
              <h1 className="text-title-1-medium text-text-primary tracking-tight">
                {isApproved
                  ? t("worker.verification.verified_active") || "Identity Verified & Active"
                  : isSuspended
                  ? t("pending.title.suspended")
                  : canReverify
                  ? t("pending.title.rejected")
                  : t("pending.title.pending")}
              </h1>

              <p className="text-body-medium text-text-secondary leading-relaxed">
                {isApproved
                  ? (t("worker.verification.welcome_verified") || `Welcome aboard {name}! Your Ethiopian Fayda biometric identity and trade certification are certified on DireSkill.`).replace("{name}", worker?.full_name || t("profile.fallback.pro"))
                  : isSuspended
                  ? t("pending.desc.suspended")
                  : canReverify
                  ? t("pending.desc.rejected")
                  : (t("worker.verification.pending_desc") || `Greetings {name}. Your Ethiopian Fayda National ID and trade credentials are currently undergoing secure cryptographic verification.`).replace("{name}", worker?.full_name || t("profile.fallback.pro"))}
              </p>
            </div>
          </div>

          {/* Verification Reason / Flag */}
          {(needsAttention && (worker?.verification_reason || isRejected || isSuspended)) && (
            <div className="rounded-2xl border border-chart-5/30 bg-chart-5/10 p-4 text-start space-y-1">
              <p className="text-[10px] font-black uppercase tracking-wider text-chart-5">
                {t("pending.auditFeedback")}
              </p>
              <p className="text-caption-1-semibold text-text-primary">
                {worker?.verification_reason ||
                  "Document image resolution below 300 DPI or Fayda barcode unreadable."}
              </p>
            </div>
          )}

          {/* Credentials Breakdown Table */}
          <div className="rounded-2xl border border-border-button-default bg-background-secondary-default p-4 space-y-3 text-caption-1-semibold">
            <div className="flex justify-between items-center">
              <span className="text-text-tertiary uppercase tracking-wider text-[10px] font-bold">
                {t("pending.platformRole")}
              </span>
              <span className="text-text-primary font-bold">{t("pending.certifiedPro")}</span>
            </div>

            <div className="flex justify-between items-center border-t border-separator-border pt-2.5">
              <span className="text-text-tertiary uppercase tracking-wider text-[10px] font-bold">
                {t("pending.faydaDocLabel")}
              </span>
              <span
                className={cx(
                  "font-bold",
                  worker?.has_fayda_doc ? "text-accent-600" : "text-chart-5"
                )}
              >
                {worker?.has_fayda_doc ? t("pending.docUploaded") : t("pending.docMissing")}
              </span>
            </div>

            <div className="flex justify-between items-center border-t border-separator-border pt-2.5">
              <span className="text-text-tertiary uppercase tracking-wider text-[10px] font-bold">
                {t("pending.auditStatus")}
              </span>
              <span
                className={cx(
                  "uppercase tracking-wider font-bold",
                  isApproved
                    ? "text-accent-600"
                    : needsAttention
                    ? "text-chart-5"
                    : "text-chart-4"
                )}
              >
                {tSafe(`verification.status.${accountState}`, accountState.replaceAll("_", " "))}
              </span>
            </div>
          </div>

          {/* Form when resubmission is needed */}
          {canReverify && (
            <div className="pt-2 text-start">
              <VerificationResubmitForm
                mode={isIncomplete ? "complete" : isRevoked ? "reverify" : "resubmit"}
                onSubmitted={() => {
                  setWorker((prev: any) =>
                    prev
                      ? {
                          ...prev,
                          verification_status: "pending",
                          is_verified: false,
                          has_fayda_doc: true,
                          verification_reason: null,
                        }
                      : prev
                  );
                  router.refresh();
                }}
              />
            </div>
          )}

          {isApproved && (
            <div className="pt-2">
              <Link
                href="/worker/dashboard"
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent-600 py-4 text-caption-1-semibold font-bold uppercase tracking-wider text-white hover:bg-accent-700 transition"
              >
                <span>{t("pending.enterDashboard")}</span>
                <RiCheckDoubleLine className="size-4" />
              </Link>
            </div>
          )}

          {/* Sign Out Button */}
          <div className="pt-2 border-t border-separator-border">
            <button
              type="button"
              onClick={() => handleAppSignOut()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-border-button-default bg-background-secondary-default py-3.5 text-caption-1-semibold font-bold text-text-secondary hover:text-text-primary hover:bg-background-tertiary-default transition cursor-pointer"
            >
              <RiLogoutBoxRLine className="size-4" />
              <span>{t("pending.signOutAccount")}</span>
            </button>
          </div>
        </div>
      </div>
  );
}
