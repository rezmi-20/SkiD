"use client";

import Link from "next/link";
import { LifeBuoy, Plus, Search, Filter } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

const STATUSES = ["all", "open", "assigned", "awaiting_user", "in_progress", "escalated", "resolved", "closed"];

export default function SupportPageHeader({
  role,
  query,
  status,
}: {
  role: "client" | "worker";
  query: string;
  status: string;
}) {
  const { t, tEnum } = useLanguage();

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold text-primary tracking-wide uppercase mb-1.5">
            <LifeBuoy className="h-3.5 w-3.5" />
            {role === "worker" ? t("support.page.workerEyebrow") : t("support.page.clientEyebrow")}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            {t("support.page.title")}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {role === "worker" ? t("support.page.workerSubtitle") : t("support.page.clientSubtitle")}
          </p>
        </div>
        <Link
          href={`/${role}/support/new`}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 active:scale-95 transition self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>{t("support.page.newTicket")}</span>
        </Link>
      </header>

      <form className="flex flex-col sm:flex-row items-stretch gap-3 rounded-2xl border border-border/70 bg-card p-3 shadow-xs">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            name="q"
            defaultValue={query}
            placeholder={t("support.page.searchPlaceholder")}
            className="w-full rounded-xl border border-border/60 bg-muted/30 pl-10 pr-3 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            name="status"
            defaultValue={status}
            className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs font-medium text-foreground outline-none focus:border-primary transition"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? t("support.page.allStatuses") : tEnum("enum.status", s)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 rounded-xl bg-secondary px-4 py-2 text-xs font-bold text-secondary-foreground hover:bg-secondary/80 active:scale-95 transition"
          >
            <Filter className="h-3.5 w-3.5" />
            <span>{t("support.page.filter")}</span>
          </button>
        </div>
      </form>
    </>
  );
}
