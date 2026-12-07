"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

export default function DisputesPageHeader({ role }: { role: "client" | "worker" }) {
  const { t } = useLanguage();
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-xs font-black uppercase tracking-widest text-primary">
          {t("disputes.page.eyebrow")}
        </p>
        <h1 className="text-3xl font-black text-on-surface">
          {t("disputes.page.title")}
        </h1>
      </div>
      <Link
        href={`/${role}/disputes/new`}
        className="rounded-lg bg-primary px-4 py-3 text-xs font-black uppercase tracking-widest text-on-primary"
      >
        {t("disputes.page.openDispute")}
      </Link>
    </header>
  );
}
