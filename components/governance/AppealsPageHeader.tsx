"use client";

import Link from "next/link";
import { Scale, Plus } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export default function AppealsPageHeader({ role }: { role: "client" | "worker" }) {
  const { t } = useLanguage();
  return (
    <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold text-primary tracking-wide uppercase mb-1.5">
          <Scale className="h-3.5 w-3.5" />
          {t("appeals.page.eyebrow")}
        </div>
        <h1 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
          {t("appeals.page.title")}
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          {t("appeals.page.subtitle")}
        </p>
      </div>
      <div>
        <Link
          href={`/${role}/appeals/new`}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-sm hover:opacity-90 active:scale-95 transition"
        >
          <Plus className="h-4 w-4" />
          <span>{t("appeals.requestNew")}</span>
        </Link>
      </div>
    </header>
  );
}
