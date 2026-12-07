"use client";

import Link from "next/link";
import { ShieldAlert, Home, UserCheck, Shield } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { SidebarWaveBackdrop } from "./SidebarWaveBackdrop";

export function AdminAccessDeniedView({ required }: { required?: string }) {
  const { t } = useLanguage();

  return (
    <div className="w-full min-h-[60vh] flex items-center justify-center p-4 sm:p-6">
      <div className="relative overflow-hidden w-full max-w-lg rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xs text-center">
        <SidebarWaveBackdrop className="h-32 opacity-50 dark:opacity-30" />
        <div className="relative z-10 space-y-6">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            {t("error.admin.notice")}
          </span>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {t("error.admin.authTitle")}
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto leading-relaxed pt-1">
            {t("error.admin.authDesc")}
          </p>
          {required && (
            <p className="text-[11px] font-mono text-muted-foreground pt-1">
              {required}
            </p>
          )}
        </div>

        <div className="p-4 rounded-xl bg-secondary/40 border border-border text-left text-xs space-y-2">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <Shield className="w-4 h-4 text-accent" />
            <span>{t("error.admin.howToProceed")}</span>
          </div>
          <ul className="text-muted-foreground space-y-1 list-disc list-inside">
            <li>{t("error.admin.step1")}</li>
            <li>{t("error.admin.step2")}</li>
            <li>{t("error.admin.step3")}</li>
          </ul>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/admin/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-accent-foreground font-bold text-xs hover:opacity-90 transition shadow-xs"
          >
            <Home className="w-4 h-4" />
            <span>{t("common.returnDashboard")}</span>
          </Link>

          <Link
            href="/admin/profile"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground font-semibold text-xs border border-border transition"
          >
            <UserCheck className="w-4 h-4 text-muted-foreground" />
            <span>{t("error.admin.checkProfile")}</span>
          </Link>
        </div>
        </div>
      </div>
    </div>
  );
}
