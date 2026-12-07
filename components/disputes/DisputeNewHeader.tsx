"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

export default function DisputeNewHeader({ role }: { role: "client" | "worker" }) {
  const { t } = useLanguage();
  return (
    <>
      <Link
        href={`/${role}/disputes`}
        className="text-xs font-black uppercase tracking-widest text-primary"
      >
        {t("disputes.new.back")}
      </Link>
      <header>
        <p className="text-xs font-black uppercase tracking-widest text-primary">
          {t("disputes.new.eyebrow")}
        </p>
        <h1 className="text-3xl font-black text-on-surface">
          {t("disputes.new.title")}
        </h1>
      </header>
    </>
  );
}
