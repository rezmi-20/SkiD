"use client";

import { useEffect, useState } from "react";
import { WifiOff, RefreshCw } from "lucide-react";

export default function OfflineStatusManager() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const updateStatus = () => {
      setIsOffline(!window.navigator.onLine);
    };

    updateStatus();
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);
    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-1.5rem)] max-w-md rounded-2xl border border-amber-500/30 bg-zinc-950/95 px-4 py-2.5 text-white shadow-2xl backdrop-blur-md flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />
        <p className="text-xs font-medium text-zinc-200 leading-snug">
          Offline mode — viewing saved pages. Connect to perform live actions.
        </p>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 transition shrink-0 cursor-pointer"
      >
        <RefreshCw className="h-3 w-3" />
        Retry
      </button>
    </div>
  );
}
