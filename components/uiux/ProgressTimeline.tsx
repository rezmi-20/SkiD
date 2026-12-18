"use client";

import { RiCheckLine, RiAlertLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

export interface TimelineStep {
  id: string;
  label: string;
  hint?: string;
}

/**
 * Shared progress timeline for onboarding, verification, money state and
 * disputes. `current` is the index of the active step; earlier steps are
 * done. `tone="danger"` marks the active step as blocked/disputed.
 */
export default function ProgressTimeline({
  steps,
  current,
  tone = "default",
  ariaLabel,
  className = "",
}: {
  steps: TimelineStep[];
  current: number;
  tone?: "default" | "danger";
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <ol aria-label={ariaLabel} className={cx("flex w-full items-start", className)}>
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        const danger = active && tone === "danger";
        return (
          <li key={step.id} className="flex min-w-0 flex-1 flex-col items-center text-center" aria-current={active ? "step" : undefined}>
            <div className="flex w-full items-center" aria-hidden="true">
              <span className={cx("h-0.5 flex-1 rounded", i === 0 ? "opacity-0" : done || active ? "bg-[#45BA50]" : "bg-slate-200 dark:bg-zinc-700")} />
              <span
                className={cx(
                  "flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-black",
                  danger
                    ? "border-red-500 bg-red-500 text-white"
                    : done
                      ? "border-[#45BA50] bg-[#45BA50] text-white"
                      : active
                        ? "border-[#45BA50] bg-[#45BA50]/10 text-[#2f8f3a] dark:text-[#a4fe47]"
                        : "border-slate-200 bg-white text-slate-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-500",
                )}
              >
                {danger ? <RiAlertLine className="size-4" /> : done ? <RiCheckLine className="size-4" /> : i + 1}
              </span>
              <span className={cx("h-0.5 flex-1 rounded", i === steps.length - 1 ? "opacity-0" : done ? "bg-[#45BA50]" : "bg-slate-200 dark:bg-zinc-700")} />
            </div>
            <span className={cx("mt-1.5 px-0.5 text-[10px] font-bold leading-tight sm:text-[11px]", active ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-zinc-400")}>
              {step.label}
            </span>
            {active && step.hint && (
              <span className="mt-0.5 px-0.5 text-[10px] leading-tight text-slate-400 dark:text-zinc-500">{step.hint}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Map a payment/job status string to a money-state timeline position. */
export function moneyStateIndex(status: string | null | undefined): { index: number; tone: "default" | "danger" } {
  const s = String(status || "").toLowerCase();
  if (["disputed", "dispute", "frozen", "held_dispute", "chargeback"].includes(s)) return { index: 3, tone: "danger" };
  if (["released", "paid", "closed", "completed", "refunded"].includes(s)) return { index: 4, tone: "default" };
  if (["completion_requested", "payment_pending", "pending_verification", "awaiting"].includes(s)) return { index: 3, tone: "default" };
  if (["active", "in_progress", "accepted"].includes(s)) return { index: 2, tone: "default" };
  if (["held", "initiated", "pending"].includes(s)) return { index: 1, tone: "default" };
  return { index: 0, tone: "default" };
}
