"use client";

import Link from "next/link";
import {
  RiCheckboxCircleFill,
  RiErrorWarningLine,
  RiFileTextLine,
  RiDashboardLine,
  RiBankCardLine,
  RiExternalLinkLine,
} from "@remixicon/react";
import { getPaymentReceiptHref } from "@/lib/config";
import { useLanguage } from "@/context/LanguageContext";
import type { PaymentProcessingResult } from "@/lib/payment-processing";

function formatMoney(value: number | undefined) {
  return `${Math.round(Number(value ?? 0)).toLocaleString()} ETB`;
}

export default function PaymentSuccessContent({
  result,
  isDemo,
  dashboardHref,
}: {
  result: PaymentProcessingResult;
  isDemo: boolean;
  dashboardHref: string;
}) {
  const { t, tEnum } = useLanguage();
  const breakdown = result.breakdown;

  const receiptHref = result.success
    ? getPaymentReceiptHref({
        paymentId: result.paymentId,
        chapaReference: result.chapaReference,
      })
    : null;

  return (
    <main className="min-h-screen bg-background-primary-default text-text-primary px-4 py-8 font-['Inter',system-ui,sans-serif]">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        {/* Status Card */}
        <section className="rounded-[2.5rem] border border-border-button-default bg-background-primary-default p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-3">
              <div
                className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl border ${
                  result.success
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                    : "border-red-500/30 bg-red-500/10 text-red-500"
                }`}
              >
                {result.success ? (
                  <RiCheckboxCircleFill className="w-8 h-8 text-emerald-500" />
                ) : (
                  <RiErrorWarningLine className="w-8 h-8 text-red-500" />
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-text-primary">
                {result.success ? t("paySuccess.confirmedTitle") : t("paySuccess.issueTitle")}
              </h1>
              <p className="text-xs sm:text-sm text-text-secondary leading-relaxed max-w-md">
                {isDemo ? t("paySuccess.demoMessage") : result.message}
              </p>
            </div>

            <span
              className={`inline-flex shrink-0 rounded-full border px-3.5 py-1 text-xs font-black uppercase tracking-wider self-start ${
                result.success
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
              }`}
            >
              {result.success ? t("paySuccess.verifiedByChapa") : t("paySuccess.needsReview")}
            </span>
          </div>

          {/* Reference Meta */}
          <div className="grid gap-3 sm:grid-cols-2 border-t border-border-button-default/70 pt-5">
            <div className="rounded-2xl bg-background-secondary-default p-3.5 border border-border-button-default">
              <p className="text-[10px] font-black uppercase tracking-wider text-text-tertiary">{t("paySuccess.txRef")}</p>
              <p className="mt-1 truncate font-mono text-xs font-bold text-text-primary">{result.txRef || t("paySuccess.notProvided")}</p>
            </div>
            <div className="rounded-2xl bg-background-secondary-default p-3.5 border border-border-button-default">
              <p className="text-[10px] font-black uppercase tracking-wider text-text-tertiary">{t("paySuccess.settlementStatus")}</p>
              <p className="mt-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 capitalize">{tEnum("enum.status", result.status)}</p>
            </div>
          </div>

          {receiptHref && (
            <div className="border-t border-border-button-default/70 pt-5 space-y-2">
              <a
                href={receiptHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-border-button-default bg-background-secondary-default hover:bg-background-secondary-hover text-xs sm:text-sm font-bold uppercase tracking-wider text-text-primary transition active:scale-[0.98]"
              >
                <RiFileTextLine className="w-4 h-4 text-emerald-500" />
                <span>{t("pay.officialChapaReceipt")}</span>
                <RiExternalLinkLine className="w-3.5 h-3.5 text-text-tertiary" />
              </a>
              <p className="text-[10px] text-center text-text-tertiary">
                {t("paySuccess.receiptNote")}
              </p>
            </div>
          )}
        </section>

        {/* Breakdown Card */}
        {breakdown && (
          <section className="rounded-[2.5rem] border border-border-button-default bg-background-primary-default p-6 sm:p-8 shadow-sm space-y-4">
            <h2 className="text-sm font-black uppercase tracking-wider text-text-primary">{t("paySuccess.breakdownTitle")}</h2>
            <div className="grid gap-2.5 text-xs sm:text-sm border-t border-border-button-default/70 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">{t("paySuccess.clientPaid")}</span>
                <span className="font-extrabold text-text-primary">{formatMoney(breakdown.amount)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-secondary">{t("paySuccess.platformFee")}</span>
                <span className="font-semibold text-text-tertiary">{formatMoney(breakdown.commissionAmount)}</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-background-secondary-default p-4 border border-border-button-default mt-1">
                <div>
                  <span className="font-bold text-text-primary block text-xs">{t("paySuccess.artisanReceived")}</span>
                  <span className="text-[10px] text-text-tertiary">{t("paySuccess.splitPayout")}</span>
                </div>
                <span className="font-black text-xl text-emerald-600 dark:text-emerald-400">
                  {formatMoney(breakdown.netAmount)}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Navigation Buttons */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href={dashboardHref}
            className="flex h-12 items-center justify-center gap-2 rounded-full bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs sm:text-sm font-black uppercase tracking-wider shadow-md hover:opacity-90 transition active:scale-95"
          >
            <RiDashboardLine className="w-4 h-4" />
            <span>{t("paySuccess.goToDashboard")}</span>
          </Link>
          <Link
            href="/client/payments"
            className="flex h-12 items-center justify-center gap-2 rounded-full border border-border-button-default bg-background-primary-default hover:bg-background-secondary-hover text-xs sm:text-sm font-black uppercase tracking-wider text-text-primary transition active:scale-95"
          >
            <RiBankCardLine className="w-4 h-4" />
            <span>{t("paySuccess.paymentsHistory")}</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
