"use client";

import { useEffect, useState } from "react";
import { Shield } from "lucide-react";

export const ADMIN_TAB_SESSION_KEY = "skid-admin-tab-active";

export function AdminTabSessionGuard({ children }: { children: React.ReactNode }) {
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    let active = true;

    const expireAndRedirect = async () => {
      try {
        window.sessionStorage.removeItem(ADMIN_TAB_SESSION_KEY);
      } catch {
        // ignore storage failures
      }
      await fetch("/api/admin/sign-out", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      }).catch(() => undefined);
      window.location.replace("/admin/login?logout=1");
    };

    const verifyTabOwnership = () => {
      try {
        const hasTabSession = window.sessionStorage.getItem(ADMIN_TAB_SESSION_KEY) === "1";
        if (!hasTabSession) {
          if (active) setVerified(false);
          void expireAndRedirect();
          return;
        }
        if (active) setVerified(true);
      } catch {
        if (active) setVerified(false);
        void expireAndRedirect();
      }
    };

    verifyTabOwnership();

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        verifyTabOwnership();
      }
    };

    window.addEventListener("pageshow", onPageShow);
    return () => {
      active = false;
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  if (!verified) {
    return (
      <div className="min-h-screen w-full bg-background text-foreground flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-11 h-11 rounded-2xl border border-border bg-card flex items-center justify-center shadow-xs">
          <Shield className="w-5 h-5 text-primary animate-pulse" />
        </div>
        <p className="text-xs font-semibold text-muted-foreground">
          Verifying administrator tab session...
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
