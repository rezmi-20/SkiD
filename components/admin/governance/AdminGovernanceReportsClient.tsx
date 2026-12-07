"use client";

import { useLanguage } from "@/context/LanguageContext";

function n(value: unknown) {
  return Number(value || 0).toLocaleString();
}

export function AdminGovernanceReportsClient({
  report,
  indicators,
  period,
  from,
  to,
}: {
  report: any;
  indicators: any[];
  period: string;
  from: string;
  to: string;
}) {
  const { t } = useLanguage();

  return (
    <div className="space-y-6 pb-16">
      <header>
        <p className="text-xs font-black uppercase tracking-widest text-primary">{t("adminExtra.govReports.eyebrow")}</p>
        <h1 className="text-3xl font-black text-on-surface">{t("adminExtra.govReports.title")}</h1>
      </header>
      <form className="grid gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 md:grid-cols-4">
        <select name="period" defaultValue={period} className="rounded-lg border border-outline-variant bg-surface-container text-on-surface p-3 text-sm">
          <option value="today">{t("adminExtra.govReports.today")}</option>
          <option value="last_7_days">{t("adminExtra.govReports.last7")}</option>
          <option value="last_30_days">{t("adminExtra.govReports.last30")}</option>
          <option value="custom">{t("adminExtra.govReports.custom")}</option>
        </select>
        <input name="from" type="date" defaultValue={from} className="rounded-lg border border-outline-variant bg-surface-container text-on-surface p-3 text-sm" />
        <input name="to" type="date" defaultValue={to} className="rounded-lg border border-outline-variant bg-surface-container text-on-surface p-3 text-sm" />
        <button className="rounded-lg bg-surface-container text-on-surface hover:bg-surface-container-high px-4 py-3 text-xs font-black uppercase tracking-widest transition-colors">
          {t("adminExtra.govReports.apply")}
        </button>
      </form>
      <div className="grid gap-4 md:grid-cols-3">
        <Metric
          title={t("adminExtra.govReports.users")}
          rows={[
            [t("adminExtra.reports.cat.clients"), report.users.total_clients],
            [t("adminExtra.reports.cat.workers"), report.users.total_workers],
            [t("adminExtra.govReports.verifiedWorkers"), report.users.verified_workers],
            [t("adminExtra.govReports.verifiedClients"), report.users.verified_clients],
            [t("adminExtra.govReports.pendingVerif"), report.users.pending_verification],
          ]}
        />
        <Metric
          title={t("adminExtra.govReports.jobs")}
          rows={[
            [t("adminExtra.govReports.created"), report.jobs.jobs_created],
            [t("adminExtra.common.active"), report.jobs.jobs_active],
            [t("adminExtra.govReports.completed"), report.jobs.jobs_completed],
            [t("adminExtra.reports.cat.disputes"), report.jobs.jobs_disputed],
          ]}
        />
        <Metric
          title={t("adminExtra.govReports.payments")}
          rows={[
            [t("adminExtra.govReports.verified"), report.payments.verified_payments],
            [t("adminExtra.govReports.completed"), report.payments.released_payments],
            [t("adminExtra.govReports.held"), report.payments.held_payments],
            [t("adminExtra.govReports.finReviews"), report.payments.financial_review_cases],
          ]}
        />
        <Metric
          title={t("adminExtra.govReports.disputes")}
          rows={[
            [t("adminExtra.govReports.open"), report.disputes.open_disputes],
            [t("adminExtra.common.review"), report.disputes.under_review_disputes],
            [t("adminExtra.govReports.resolvedTickets"), report.disputes.resolved_disputes],
            [t("adminExtra.govReports.escalations"), report.disputes.escalated_disputes],
          ]}
        />
        <Metric
          title={t("adminExtra.govReports.support")}
          rows={[
            [t("adminExtra.govReports.openTickets"), report.support.open_tickets],
            [t("adminExtra.govReports.resolvedTickets"), report.support.resolved_tickets],
            [t("adminExtra.govReports.escalations"), report.support.escalations],
            [t("adminExtra.govReports.avgHours"), Math.round(Number(report.support.avg_resolution_hours || 0))],
          ]}
        />
      </div>
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
        <h2 className="text-sm font-black uppercase tracking-widest">{t("adminExtra.govReports.neutralMetrics")}</h2>
        <p className="mt-2 text-xs font-bold text-on-surface-variant">{report.note}</p>
        <div className="mt-4 space-y-2">
          {report.adminOps.map((row: any) => (
            <div key={row.id} className="grid gap-3 rounded-lg border border-outline-variant bg-surface-container p-3 text-sm md:grid-cols-6">
              <span className="font-black">{row.admin_employee_id}</span>
              <span>{row.full_name}</span>
              <span>{row.admin_role}</span>
              <span>{t("adminExtra.reports.col.verifs")} {n(row.verification_decisions)}</span>
              <span>{t("adminExtra.reports.col.support")} {n(row.support_tickets_handled)}</span>
              <span>{t("adminExtra.reports.col.sensitive")} {n(row.sensitive_access_count)}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
        <h2 className="text-sm font-black uppercase tracking-widest">{t("adminExtra.govReports.misuseIndicators")}</h2>
        <div className="mt-4 space-y-2">
          {indicators.map((row: any) => (
            <div key={row.id} className="grid gap-3 rounded-lg border border-outline-variant bg-surface-container p-3 text-sm md:grid-cols-5">
              <span className="font-black">{row.admin_employee_id}</span>
              <span>{row.full_name}</span>
              <span>{row.admin_role}</span>
              <span>{row.misuse_flag}</span>
              <span>FIN {n(row.fin_reveal_count)} · {n(row.high_risk_count)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Metric({ title, rows }: { title: string; rows: Array<[string, unknown]> }) {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
      <h2 className="text-sm font-black uppercase tracking-widest">{title}</h2>
      <div className="mt-3 space-y-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between text-sm">
            <span className="font-bold text-on-surface-variant">{label}</span>
            <span className="font-black">{n(value)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
