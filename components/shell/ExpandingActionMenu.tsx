"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, X, Search, Briefcase, FileText, CreditCard, Wallet, Scale } from "lucide-react";
import { triggerHaptic } from "@/lib/haptics";

interface ExpandingActionMenuProps {
  role: "client" | "worker";
  visible: boolean;
}

const MENU_EASE = [0.32, 0.72, 0, 1] as const;

/**
 * Floating action button that smoothly morphs into a contextual workspace menu
 * for secondary mobile destinations (Contracts, Payments/Earnings, Disputes, Requests).
 */
export default function ExpandingActionMenu({ role, visible }: ExpandingActionMenuProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!visible) setOpen(false);
  }, [visible]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!visible) return null;

  const actions =
    role === "client"
      ? [
          { label: "Find Artisan", href: "/client/search", icon: Search },
          { label: "Contracts", href: "/client/contracts", icon: FileText },
          { label: "Payments", href: "/client/payments", icon: CreditCard },
          { label: "Disputes", href: "/client/disputes", icon: Scale },
        ]
      : [
          { label: "Job Requests", href: "/worker/jobs", icon: Briefcase },
          { label: "Contracts", href: "/worker/contracts", icon: FileText },
          { label: "Earnings", href: "/worker/earnings", icon: Wallet },
          { label: "Disputes", href: "/worker/disputes", icon: Scale },
        ];

  return (
    <>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="expanding-menu-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: MENU_EASE }}
            onClick={() => setOpen(false)}
            className="lg:hidden fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      <div className="lg:hidden fixed bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.75rem)] end-4 z-50">
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.div
              key="expanded-quick-menu"
              layout
              initial={{ opacity: 0, scale: 0.9, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 8 }}
              transition={{ duration: 0.22, ease: MENU_EASE }}
              style={{ transformOrigin: "bottom right" }}
              className="w-56 rounded-3xl border border-border-button-default bg-background-primary-default/95 backdrop-blur-2xl p-2.5 shadow-2xl space-y-1"
            >
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-separator-border">
                <span className="text-[10px] font-black uppercase tracking-wider text-text-tertiary">
                  Quick Access
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close quick menu"
                  className="p-1.5 rounded-full text-text-tertiary hover:text-text-primary cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {actions.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      triggerHaptic("light");
                      setOpen(false);
                    }}
                    className="flex items-center gap-3 min-h-[44px] px-3 py-2 rounded-2xl text-xs font-bold text-text-primary hover:bg-background-secondary-default active:scale-[0.98] transition"
                  >
                    <Icon className="w-4 h-4 text-[#45BA50] shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </motion.div>
          ) : (
            <motion.button
              key="collapsed-quick-trigger"
              type="button"
              layout
              onClick={() => {
                triggerHaptic("selection");
                setOpen(true);
              }}
              aria-label="Open quick navigation menu"
              whileTap={{ scale: 0.92 }}
              transition={{ duration: 0.16, ease: MENU_EASE }}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-[#45BA50]/35 bg-[#134e27] text-[#a4fe47] shadow-[0_8px_24px_rgba(0,0,0,0.28)] cursor-pointer touch-manipulation"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
