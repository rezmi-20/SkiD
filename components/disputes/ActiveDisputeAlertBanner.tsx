"use client";

import Link from "next/link";
import { RiScales3Line, RiAlertLine, RiArrowRightSLine } from "@remixicon/react";

export interface DashboardActiveDispute {
  id: string;
  title: string;
  status: string;
  job_title: string;
  opened_by_role: string;
  pending_response_from?: string | null;
  pending_instruction?: string | null;
}

interface ActiveDisputeAlertBannerProps {
  role: "client" | "worker";
  disputes?: DashboardActiveDispute[];
}

export default function ActiveDisputeAlertBanner({
  role,
  disputes = [],
}: ActiveDisputeAlertBannerProps) {
  if (!disputes || disputes.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {disputes.map((d) => {
        const needsMyResponse = d.pending_response_from === role;
        const openedByOther = d.opened_by_role && d.opened_by_role !== role;

        return (
          <div
            key={d.id}
            className={`rounded-3xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${
              needsMyResponse
                ? "border-rose-500/40 bg-rose-500/10 text-text-primary"
                : "border-amber-500/35 bg-amber-500/10 text-text-primary"
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                  needsMyResponse
                    ? "bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-400"
                    : "bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400"
                }`}
              >
                {needsMyResponse ? (
                  <RiAlertLine className="w-5 h-5" />
                ) : (
                  <RiScales3Line className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 space-y-0.5">
                <span
                  className={`text-[10px] font-black uppercase tracking-wider block ${
                    needsMyResponse
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-amber-700 dark:text-amber-400"
                  }`}
                >
                  {needsMyResponse
                    ? "DireSkill Admin Request — Action Needed"
                    : openedByOther
                    ? `Dispute Opened Against Job (${d.opened_by_role})`
                    : "Active Dispute Under Review"}
                </span>
                <p className="text-sm font-bold text-text-primary truncate">
                  {d.job_title} · {d.title}
                </p>
                {needsMyResponse && d.pending_instruction ? (
                  <p className="text-xs text-text-secondary line-clamp-2">
                    Admin request: "{d.pending_instruction}"
                  </p>
                ) : (
                  <p className="text-xs text-text-secondary">
                    Status: {String(d.status).replace(/_/g, " ")}. Submit evidence or review updates in the dispute center.
                  </p>
                )}
              </div>
            </div>

            <Link
              href={`/${role}/disputes/${d.id}`}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 h-10 text-xs font-bold shrink-0 transition active:scale-95 ${
                needsMyResponse
                  ? "bg-rose-600 hover:bg-rose-700 text-white"
                  : "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90"
              }`}
            >
              <span>{needsMyResponse ? "Respond & Upload Evidence" : "Open Dispute Case"}</span>
              <RiArrowRightSLine className="w-4 h-4" />
            </Link>
          </div>
        );
      })}
    </div>
  );
}
