"use client";

import { useLanguage } from "@/context/LanguageContext";
import ProgressTimeline, { moneyStateIndex } from "./ProgressTimeline";

/** Phase 3 money-state card: where the money is, in plain language. */
export default function MoneyTimelineCard({ status }: { status?: string | null }) {
  const { t } = useLanguage();
  const money = moneyStateIndex(status);
  return (
    <section className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90 sm:p-5">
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
    </section>
  );
}
