"use client";

import { useState } from "react";
import Link from "next/link";
import {
  RiBankCardLine,
  RiReceiptLine,
  RiArrowRightLine,
  RiCheckDoubleLine,
  RiShieldCheckFill,
  RiTimeLine,
  RiEyeLine,
  RiAlertLine,
  RiFlashlightFill,
} from "@remixicon/react";
import { getPaymentReceiptHref } from "@/lib/config";
import { cx } from "@/utils/cx";
import { useLanguage } from "@/context/LanguageContext";

interface PaymentRecord {
  jobId: string;
  paymentId?: string | null;
  jobTitle: string;
  workerName: string;
  total: number;
  netAmount: number;
  jobStatus: string;
  paymentStatus: string;
  chapaRef?: string | null;
  chapaReference?: string | null;
  createdAt: string | Date;
}

const DEMO_PAYMENTS: PaymentRecord[] = [
  {
    jobId: "demo",
    paymentId: "pay-101",
    jobTitle: "Commercial Satellite Dish & LNB Alignment",
    workerName: "Tadesse Hailu",
    total: 4000,
    netAmount: 3800,
    jobStatus: "payment_pending",
    paymentStatus: "held",
    chapaRef: "CP-TXN-2026-9082",
    createdAt: new Date(Date.now() - 864e5).toISOString(),
  },
  {
    jobId: "demo-2",
    paymentId: "pay-102",
    jobTitle: "Master Bathroom Plumbing & Drain Fixtures",
    workerName: "Yonas Mekonnen",
    total: 6500,
    netAmount: 6175,
    jobStatus: "completed",
    paymentStatus: "released",
    chapaRef: "CP-TXN-2026-8814",
    createdAt: new Date(Date.now() - 4 * 864e5).toISOString(),
  },
];

function formatMoney(value: number) {
  return `${Math.round(value).toLocaleString()} ETB`;
}

function formatDate(value: string | Date) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function StatusBadge({ status }: { status: string }) {
  const { t, tEnum } = useLanguage();
  if (status === "released") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border border-accent-500/30 bg-accent-500/10 text-accent-700 dark:text-accent-300">
        <RiCheckDoubleLine className="size-3" />
        <span>{t("payments.status.released")}</span>
      </span>
    );
  }
  if (status === "held") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border border-chart-4/30 bg-chart-4/10 text-chart-4">
        <RiShieldCheckFill className="size-3" />
        <span>{t("payments.status.held")}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border border-border-button-default bg-background-secondary-default text-text-tertiary">
      <RiTimeLine className="size-3" />
      <span>{tEnum("enum.status", status)}</span>
    </span>
  );
}

export default function ClientPaymentsContent({ payments = [] }: { payments: PaymentRecord[] }) {
  const { t } = useLanguage();
  const [showDemo, setShowDemo] = useState(payments.length === 0);
  const displayList = payments.length > 0 ? payments : showDemo ? DEMO_PAYMENTS : [];

  return (
    <div className="w-full overflow-x-hidden space-y-6 pb-10 sm:pb-14">
      {/* ── Page Header ── */}
      <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 shadow-xs space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-accent-600">
            {t("payments.eyebrow")}
          </span>
          <span className="size-1.5 rounded-full bg-accent-500" />
          <span className="text-caption-2 text-text-tertiary">{t("payments.gateway")}</span>
        </div>
        <h1 className="text-title-1-medium text-text-primary tracking-tight">{t("payments.title")}</h1>
        <p className="text-body-medium text-text-secondary">
          {t("payments.subtitle")}
        </p>
      </div>

      {payments.length === 0 && (
        <div className="flex items-center justify-between rounded-2xl border border-accent-500/30 bg-accent-500/10 p-3.5 text-caption-1-semibold text-text-primary">
          <div className="flex items-center gap-2">
            <RiShieldCheckFill className="size-4 text-accent-600" />
            <span>{t("payments.zeroPending")}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowDemo((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-background-primary-default px-3 py-1.5 text-[11px] font-bold text-accent-600 border border-border-button-default hover:bg-background-secondary-default transition"
          >
            <RiEyeLine className="size-3.5" />
            <span>{showDemo ? t("payments.hideSample") : t("payments.showSample")}</span>
          </button>
        </div>
      )}

      {/* ── Table Card ── */}
      <div className="rounded-3xl border border-border-button-default bg-background-primary-default shadow-xs overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-separator-border flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-title-3-semibold text-text-primary">{t("payments.recordsTitle")}</h2>
            <p className="text-caption-2 text-text-secondary">
              {t("payments.recordsDesc")}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-border-button-default bg-background-secondary-default px-3 py-1 text-caption-2 font-bold text-text-secondary">
            {t("payments.recordsCount", { count: displayList.length })}
          </span>
        </div>

        {displayList.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <div className="size-12 rounded-2xl bg-background-secondary-default flex items-center justify-center mx-auto text-text-tertiary">
              <RiBankCardLine className="size-6" />
            </div>
            <div>
              <p className="text-body-medium font-bold text-text-primary">{t("payments.emptyTitle")}</p>
              <p className="text-caption-2 text-text-secondary mt-1 max-w-xs mx-auto">
                {t("payments.emptyDesc")}
              </p>
            </div>
          </div>
        ) : (
          <>
          {/* Mobile & Foldable Card Stack (< md) */}
          <div className="md:hidden divide-y divide-separator-border">
            {displayList.map((payment) => {
              const canPay =
                ["completed", "payment_pending"].includes(payment.jobStatus) &&
                payment.paymentStatus !== "released";
              const receiptHref = getPaymentReceiptHref({
                paymentId: payment.paymentId,
                chapaReference: payment.chapaReference,
              });

              return (
                <div key={`${payment.jobId}-${payment.paymentId ?? "unpaid"}-card`} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-text-primary text-sm truncate">{payment.jobTitle}</p>
                      <p className="text-caption-2 text-text-secondary mt-0.5">
                        {payment.workerName} · {formatDate(payment.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={payment.paymentStatus} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-2xl bg-background-secondary-default p-3 text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-text-tertiary block">{t("payments.total")}</span>
                      <span className="font-bold text-text-primary tabular-nums">{formatMoney(payment.total)}</span>
                    </div>
                    <div className="text-end">
                      <span className="text-[10px] uppercase tracking-wider text-text-tertiary block">{t("payments.workerNet")}</span>
                      <span className="font-semibold text-text-secondary tabular-nums">{formatMoney(payment.netAmount)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    {payment.paymentStatus === "released" && receiptHref ? (
                      <a
                        href={receiptHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-accent-600 hover:underline"
                      >
                        <RiReceiptLine className="size-3.5" />
                        <span>{t("payments.chapaReceipt")}</span>
                      </a>
                    ) : (
                      <span className="font-mono text-[10px] text-text-tertiary truncate">
                        {payment.chapaRef || t("payments.awaitingVerification")}
                      </span>
                    )}

                    {canPay ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={`/client/pay/${payment.jobId}#manual-verification`}
                          className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-[11px] font-bold text-text-secondary hover:text-text-primary transition"
                        >
                          Verify Receipt
                        </Link>
                        <Link
                          href={`/client/pay/${payment.jobId}`}
                          className="inline-flex items-center gap-1 rounded-xl bg-accent-600 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white shadow-xs hover:bg-accent-700 active:scale-95 transition"
                        >
                          <span>{t("payments.pay")}</span>
                          <RiArrowRightLine className="size-3.5" />
                        </Link>
                      </div>
                    ) : (
                      <span className="text-caption-2 text-text-tertiary shrink-0">{t("payments.settled")}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tablet, Desktop & Smart Display Table (md and up) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-start text-caption-1-semibold">
              <thead className="bg-background-secondary-default border-b border-separator-border text-[10px] uppercase tracking-wider text-text-tertiary">
                <tr>
                  <th className="py-3.5 px-6 text-start">{t("payments.col.jobPro")}</th>
                  <th className="py-3.5 px-6 text-end">{t("payments.col.totalAmount")}</th>
                  <th className="py-3.5 px-6 text-end">{t("payments.col.workerNet")}</th>
                  <th className="py-3.5 px-6 text-center">{t("payments.col.milestoneStatus")}</th>
                  <th className="py-3.5 px-6 text-end">{t("payments.col.action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-separator-border">
                {displayList.map((payment) => {
                  const canPay =
                    ["completed", "payment_pending"].includes(payment.jobStatus) &&
                    payment.paymentStatus !== "released";
                  const receiptHref = getPaymentReceiptHref({
                    paymentId: payment.paymentId,
                    chapaReference: payment.chapaReference,
                  });

                  return (
                    <tr
                      key={`${payment.jobId}-${payment.paymentId ?? "unpaid"}`}
                      className="hover:bg-background-secondary-default/50 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <div className="space-y-1 max-w-[280px]">
                          <p className="font-bold text-text-primary truncate">{payment.jobTitle}</p>
                          <p className="text-caption-2 text-text-secondary font-medium">
                            {payment.workerName} · {formatDate(payment.createdAt)}
                          </p>
                          {payment.chapaRef && (
                            <p className="font-mono text-[10px] text-text-tertiary">{payment.chapaRef}</p>
                          )}
                          {payment.paymentStatus === "released" && receiptHref && (
                            <a
                              href={receiptHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-accent-600 hover:underline pt-0.5"
                            >
                              <RiReceiptLine className="size-3" />
                              <span>{t("payments.chapaReceipt")}</span>
                            </a>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-6 text-end font-bold text-text-primary text-body-medium">
                        {formatMoney(payment.total)}
                      </td>

                      <td className="py-4 px-6 text-end text-text-secondary">
                        {formatMoney(payment.netAmount)}
                      </td>

                      <td className="py-4 px-6 text-center">
                        <StatusBadge status={payment.paymentStatus} />
                      </td>

                      <td className="py-4 px-6 text-end">
                        {canPay ? (
                          <div className="inline-flex items-center justify-end gap-2">
                            <Link
                              href={`/client/pay/${payment.jobId}#manual-verification`}
                              className="inline-flex items-center gap-1 rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2 text-caption-1-semibold font-bold text-text-secondary hover:text-text-primary transition"
                            >
                              Verify Receipt
                            </Link>
                            <Link
                              href={`/client/pay/${payment.jobId}`}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-accent-600 px-4 py-2 text-caption-1-semibold font-bold uppercase tracking-wider text-white shadow-xs hover:bg-accent-700 active:scale-95 transition"
                            >
                              <span>{t("payments.pay")}</span>
                              <RiArrowRightLine className="size-3.5" />
                            </Link>
                          </div>
                        ) : (
                          <span className="text-caption-2 text-text-tertiary">{t("payments.settled")}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
