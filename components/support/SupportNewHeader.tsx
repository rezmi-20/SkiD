"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

export default function SupportNewHeader({ role }: { role: "client" | "worker" }) {
  const { t } = useLanguage();
  return (
    <>
      <Link
        href={`/${role}/support`}
        className="text-xs font-black uppercase tracking-widest text-primary hover:underline"
      >
        {t("support.new.back")}
      </Link>
      <header>
        <p className="text-xs font-black uppercase tracking-widest text-primary">
          {role === "worker" ? t("support.new.workerEyebrow") : t("support.new.clientEyebrow")}
        </p>
        <h1 className="text-3xl font-black text-on-surface">
          {t("support.new.title")}
        </h1>
        <p className="mt-1 text-sm text-on-surface-variant font-medium">
          {role === "worker" ? t("support.new.workerSubtitle") : t("support.new.clientSubtitle")}
        </p>
      </header>
    </>
  );
}
