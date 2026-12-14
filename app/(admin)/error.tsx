"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft, Home, UserCheck, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/context/LanguageContext";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string; status?: number };
  reset: () => void;
}) {
  const { t } = useLanguage();
  const isStaleActionError = /failed to find server action|was not found on the server|chunkloaderror|loading chunk/i.test(
    error.message || ""
  );

  useEffect(() => {
    console.warn("[ADMIN_ACCESS_NOTICE]", error);
    if (isStaleActionError && typeof window !== "undefined") {
      const key = `reloaded-skew:${window.location.pathname}`;
      if (!window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, "1");
        window.location.reload();
      }
    }
  }, [error, isStaleActionError]);

  const isMinifiedServerError =
    /minified react error/i.test(error.message || "") ||
    Boolean(error.digest);

  const isAuthError =
    !isStaleActionError &&
    (error.message?.toLowerCase().includes("permission") ||
      error.message?.toLowerCase().includes("access") ||
      error.message?.toLowerCase().includes("authorized") ||
      error.message?.toLowerCase().includes("required") ||
      (error as any).status === 403 ||
      (error as any).status === 401);

  return (
    <div className="w-full min-h-[60vh] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xs space-y-6 text-center">
        {/* Friendly Shield Icon */}
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>

        {/* Friendly Explanation */}
        <div className="space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            {t("error.admin.notice")}
          </span>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {isStaleActionError
              ? "A New Version Was Just Deployed"
              : isAuthError
              ? t("error.admin.authTitle")
              : t("error.admin.generalTitle")}
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto leading-relaxed pt-1">
            {isStaleActionError
              ? "Your open tab was running an older deployment before the latest update went live. Reload the page to continue safely."
              : isAuthError
              ? t("error.admin.authDesc")
              : isMinifiedServerError
                ? t("error.admin.generalDesc")
                : error.message || t("error.admin.generalDesc")}
          </p>
        </div>

        {/* Helpful Info Box */}
        <div className="p-4 rounded-xl bg-secondary/30 border border-border text-left text-xs space-y-2">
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

        {/* Actions */}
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

          {isStaleActionError ? (
            <Button
              variant="default"
              size="sm"
              onClick={() => window.location.reload()}
              className="text-xs"
            >
              Reload Latest Version
            </Button>
          ) : !isAuthError && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => reset()}
              className="text-xs"
            >
              {t("common.tryAgain")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

