"use client";

import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { SidebarWaveBackdrop } from "@/components/admin/SidebarWaveBackdrop";

export default function UnderConstruction({ title }: { title: string }) {
  const { t } = useLanguage();
  return (
    <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card flex flex-col items-center justify-center min-h-[60vh] p-6 text-center animate-in fade-in slide-in-from-bottom-4 duration-1000">
      <SidebarWaveBackdrop className="h-44 opacity-50 dark:opacity-30" />
      <div className="relative z-10 flex flex-col items-center space-y-8">
      <div className="w-32 h-32 bg-primary/10 rounded-full flex items-center justify-center">
         <span className="material-symbols-outlined text-primary text-[64px] animate-pulse">construction</span>
      </div>
      <div className="space-y-4">
        <h1 className="text-4xl font-black text-on-surface uppercase tracking-tighter">
          {title} <span className="text-primary italic">{t("adminExtra.underCons.module")}</span>
        </h1>
        <p className="text-on-surface-variant max-w-md mx-auto">
          {t("adminExtra.underCons.desc")}
        </p>
      </div>
      <Link 
        href="/admin/dashboard"
        className="px-8 py-4 bg-surface-container-high text-on-surface rounded-2xl text-xs font-black uppercase tracking-[0.2em] hover:bg-primary hover:text-on-primary transition-all active:scale-95 shadow-xl shadow-black/20"
      >
        {t("adminExtra.underCons.backBtn")}
      </Link>
      </div>
    </div>
  );
}
