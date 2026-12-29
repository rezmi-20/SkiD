"use client";

import { useEffect } from "react";

export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const isDev = process.env.NODE_ENV !== "production";

    if (isDev) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) {
          registration.unregister();
        }
      });
      return;
    }

    // Emergency self-healing: allow clearing SW cache via ?clear_cache=true
    if (window.location.search.includes("clear_cache=true")) {
      navigator.serviceWorker.getRegistrations().then(async (regs) => {
        await Promise.all(regs.map((r) => r.unregister()));
        if ("caches" in window) {
          const names = await caches.keys();
          await Promise.all(names.map((n) => caches.delete(n)));
        }
        window.location.href = window.location.pathname;
      });
      return;
    }

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          if (reg && typeof reg.update === "function") {
            reg.update().catch(() => {});
          }
          if (navigator.onLine) {
            const warm = () => {
              const target = navigator.serviceWorker.controller || reg?.active;
              target?.postMessage({ type: "WARM_PUBLIC_SHELL" });
            };
            if (navigator.serviceWorker.controller) {
              warm();
            } else {
              navigator.serviceWorker.ready.then(() => warm()).catch(() => {});
            }
          }
        })
        .catch((err) => console.warn("[SW] Registration failed:", err));
    };

    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register);
      return () => window.removeEventListener("load", register);
    }
  }, []);

  return null;
}
