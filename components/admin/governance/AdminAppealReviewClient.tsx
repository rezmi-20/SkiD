"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { APPEAL_OUTCOMES } from "@/lib/governance-constants";
import AppealEvidenceList from "@/components/governance/AppealEvidenceList";

interface Props {
  appeal: any;
  events: any[];
  audit: any[];
  resolveAction: (formData: FormData) => Promise<void>;
}

export function AdminAppealReviewClient({ appeal, events, audit, resolveAction }: Props) {
  const { t, dateLocale } = useLanguage();

  const formatDate = (value: unknown) =>
    value ? new Date(String(value)).toLocaleString(dateLocale) : t("adminExtra.court.notSpecified");

  return (
    <div className="space-y-6 pb-16 w-full">
      <Link
        href="/admin/appeals"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
      >
        ← {t("admin.sidebar.appeals")}
      </Link>

      <header className="rounded-xl border border-border/80 bg-card p-6 shadow-2xs space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary tracking-wide uppercase">
          {appeal.reference}
        </div>
        <h1 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
          {t("adminExtra.appealRev.title")}
        </h1>
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {t("common.status")}: <span className="text-foreground">{appeal.status}</span> · {t("adminExtra.content.col.category")}:{" "}
          <span className="text-foreground">{String(appeal.appeal_type).replaceAll("_", " ")}</span>
        </p>
      </header>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border/80 bg-card p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t("adminExtra.appealRev.origDecision")}
          </h2>
          <div className="rounded-md bg-muted/30 p-3 border border-border/60">
            <p className="text-sm font-bold text-foreground capitalize">
              {String(appeal.original_decision || t("adminExtra.court.notSpecified")).replaceAll("_", " ")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              {appeal.original_decision_reason || "—"}
            </p>
          </div>
          <p className="text-[11px] font-medium text-muted-foreground">
            {t("adminExtra.appealRev.origAdj")}{" "}
            <span className="font-mono text-foreground">{appeal.original_employee_id || t("adminExtra.common.unassigned")}</span>
          </p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t("adminExtra.appealRev.grounds")}
          </h2>
          <div className="rounded-md bg-muted/30 p-3 border border-border/60">
            <p className="text-sm font-bold text-foreground capitalize">
              {String(appeal.reason || "").replaceAll("_", " ")}
            </p>
            <p className="mt-1 text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap">{appeal.explanation}</p>
          </div>
          <p className="text-[11px] font-medium text-muted-foreground">
            {t("adminExtra.appealRev.appellant")} <span className="font-semibold text-foreground">{appeal.appellant_name}</span> ({appeal.appellant_email})
          </p>
        </div>
      </section>

      <AppealEvidenceList
        appealId={appeal.id}
        evidenceReferences={appeal.evidence_references}
        title={t("adminExtra.appealRev.evidenceTitle")}
      />

      {["appeal_requested", "appeal_under_review"].includes(appeal.status) && (
        <form action={resolveAction} className="space-y-4 rounded-xl border border-border/80 bg-card p-6 shadow-2xs">
          <div className="space-y-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
              {t("adminExtra.appealRev.renderRuling")}
            </h2>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("adminExtra.appealRev.outcomeLabel")}
            </label>
            <select
              name="outcome"
              className="w-full rounded-md border border-input bg-background p-2.5 text-xs font-semibold text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
            >
              {APPEAL_OUTCOMES.map((value) => (
                <option key={value} value={value}>
                  {value.replaceAll("_", " ").toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("adminExtra.appealRev.reasonLabel")}
            </label>
            <textarea
              name="reason"
              required
              rows={4}
              placeholder={t("adminExtra.appealRev.reasonPh")}
              className="w-full rounded-md border border-input bg-background p-3 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary leading-relaxed"
            />
          </div>

          <button className="h-9 inline-flex items-center justify-center rounded-md bg-primary px-5 text-xs font-bold uppercase tracking-wider text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer shadow-xs">
            {t("common.submit")}
          </button>
        </form>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <History title={t("adminExtra.appealRev.timeline")} rows={events} emptyText={t("adminExtra.appealRev.noEntries")} formatDate={formatDate} />
        <History title={t("adminExtra.appealRev.auditLedger")} rows={audit} emptyText={t("adminExtra.appealRev.noEntries")} formatDate={formatDate} />
      </section>
    </div>
  );
}

function History({
  title,
  rows,
  emptyText,
  formatDate,
}: {
  title: string;
  rows: any[];
  emptyText: string;
  formatDate: (v: unknown) => string;
}) {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
      <h2 className="text-sm font-black uppercase tracking-widest">{title}</h2>
      <div className="mt-3 space-y-2">
        {rows.length === 0 ? (
          <p className="text-sm font-bold text-on-surface-variant">{emptyText}</p>
        ) : (
          rows.map((row: any) => (
            <div key={row.id} className="rounded-lg border border-outline-variant bg-surface-container p-3 text-sm">
              <p className="font-black uppercase tracking-wider">{String(row.event_type || row.action).replaceAll("_", " ")}</p>
              <p className="text-xs font-bold text-on-surface-variant">{formatDate(row.created_at)}</p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
