"use client";

import { useState } from "react";
import Link from "next/link";
import {
  RiScales3Line,
  RiArrowRightLine,
  RiTimeLine,
  RiCheckDoubleLine,
  RiShieldFlashLine,
  RiEyeLine,
} from "@remixicon/react";
import { cx } from "@/utils/cx";
import { useLanguage } from "@/context/LanguageContext";
import ProgressTimeline from "@/components/uiux/ProgressTimeline";

const SAMPLE_DISPUTES = [
  {
    id: "demo",
    titleKey: "disputes.demo.sample1.title" as const,
    jobTitleKey: "disputes.demo.sample1.jobTitle" as const,
    title: "Incomplete Signal Calibration and Missing LNB Bracket",
    job_title: "Commercial Satellite Dish & LNB Alignment",
    category: "incomplete_work",
    status: "under_investigation",
    required_action: "worker_response_required",
    created_at: "2026-11-13T10:00:00Z",
  },
  {
    id: "demo-resolved",
    titleKey: "disputes.demo.sample2.title" as const,
    jobTitleKey: "disputes.demo.sample2.jobTitle" as const,
    title: "Unapproved Material Substitutions for Copper Piping",
    job_title: "Piassa Villa Plumbing Installation & Pressure Test",
    category: "quality_of_work",
    status: "resolved",
    required_action: "none",
    created_at: "2026-11-08T14:30:00Z",
  },
];

export default function UserDisputesList({
  disputes,
  role,
}: {
  disputes: any[];
  role: "client" | "worker";
}) {
  const { t, tEnum } = useLanguage();
  const [showDemoCases, setShowDemoCases] = useState(disputes.length === 0);

  const displayList = disputes.length > 0 ? disputes : showDemoCases ? SAMPLE_DISPUTES : [];

  return (
    <div className="space-y-4">
      {disputes.length === 0 && (
        <div className="flex items-center justify-between rounded-2xl border border-accent-500/30 bg-accent-500/10 p-3.5 text-caption-1-semibold text-text-primary">
          <div className="flex items-center gap-2">
            <RiShieldFlashLine className="size-4 text-accent-600" />
            <span>{t("disputes.list.zeroOpen")}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowDemoCases((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-background-primary-default px-3 py-1.5 text-[11px] font-bold text-accent-600 border border-border-button-default hover:bg-background-secondary-default transition"
          >
            <RiEyeLine className="size-3.5" />
            <span>{showDemoCases ? t("disputes.list.hideDemo") : t("disputes.list.showDemo")}</span>
          </button>
        </div>
      )}

      {displayList.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border-button-default bg-background-primary-default p-12 text-center space-y-3">
          <div className="size-12 rounded-2xl bg-background-secondary-default text-text-tertiary flex items-center justify-center mx-auto">
            <RiScales3Line className="size-6" />
          </div>
          <div>
            <p className="text-body-medium font-bold text-text-primary">{t("disputes.list.emptyTitle")}</p>
            <p className="text-caption-2 text-text-secondary mt-1 max-w-sm mx-auto">
              {t("disputes.list.emptyDesc")}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {displayList.map((dispute) => {
            const isResolved = dispute.status === "resolved";
            const targetHref = dispute.id.startsWith("demo")
              ? `/${role}/disputes/demo`
              : `/${role}/disputes/${dispute.id}`;
            const displayTitle = dispute.titleKey ? t(dispute.titleKey) : (dispute.title || dispute.job_title);
            const displayJobTitle = dispute.jobTitleKey ? t(dispute.jobTitleKey) : dispute.job_title;

            return (
              <Link
                key={dispute.id}
                href={targetHref}
                className="group block rounded-3xl border border-border-button-default bg-background-primary-default p-5 sm:p-6 transition-all hover:border-accent-500/50 hover:shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-background-secondary-default text-text-secondary border border-border-button-default">
                        {tEnum("disputes.cat", dispute.category || "general")}
                      </span>
                      <span className="text-[11px] text-text-tertiary">
                        {displayJobTitle}
                      </span>
                    </div>

                    <h3 className="text-title-3-semibold text-text-primary group-hover:text-accent-600 transition-colors">
                      {displayTitle}
                    </h3>
                  </div>

                  <span
                    className={cx(
                      "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider shrink-0",
                      isResolved
                        ? "border border-accent-500/30 bg-accent-500/10 text-accent-700 dark:text-accent-300"
                        : "border border-chart-4/30 bg-chart-4/10 text-chart-4"
                    )}
                  >
                    {isResolved ? (
                      <RiCheckDoubleLine className="size-3.5" />
                    ) : (
                      <RiTimeLine className="size-3.5" />
                    )}
                    <span>{tEnum("enum.status", dispute.status)}</span>
                  </span>
                </div>

                <div className="mt-4">
                  <ProgressTimeline
                    ariaLabel={t("uiux.dispute.review")}
                    tone={isResolved ? "default" : "danger"}
                    current={
                      isResolved
                        ? 3
                        : dispute.status === "under_investigation" ||
                            dispute.status === "in_review" ||
                            dispute.status === "under_review"
                          ? 2
                          : dispute.required_action && dispute.required_action !== "none"
                            ? 1
                            : 0
                    }
                    steps={[
                      { id: "opened", label: t("uiux.dispute.opened") },
                      { id: "evidence", label: t("uiux.dispute.evidence") },
                      { id: "review", label: t("uiux.dispute.review") },
                      { id: "resolved", label: t("uiux.dispute.resolved") },
                    ]}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-separator-border pt-3 text-caption-2 text-text-secondary">
                  <span>
                    {t("disputes.list.requiredAction")}{" "}
                    <strong className="text-text-primary font-semibold">
                      {tEnum("disputes.action", dispute.required_action || "none")}
                    </strong>
                  </span>

                  <span className="inline-flex items-center gap-1 font-bold text-accent-600 group-hover:translate-x-0.5 transition-transform">
                    <span>{t("disputes.list.inspectDetails")}</span>
                    <RiArrowRightLine className="size-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
