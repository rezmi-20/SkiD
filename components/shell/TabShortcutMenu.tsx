"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { triggerHaptic } from "@/lib/haptics";

export interface TabShortcutItem {
  label: string;
  href: string;
  badge?: number;
}

interface TabShortcutMenuProps {
  open: boolean;
  title: string;
  shortcuts: TabShortcutItem[];
  onClose: () => void;
}

const MENU_EASE = [0.32, 0.72, 0, 1] as const;

/**
 * Compact blurred quick-shortcut popover triggered by long-pressing a mobile bottom tab.
 */
export default function TabShortcutMenu({
  open,
  title,
  shortcuts,
  onClose,
}: TabShortcutMenuProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence initial={false}>
      {open && shortcuts.length > 0 && (
        <>
          <motion.div
            key="tab-shortcut-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: MENU_EASE }}
            onClick={onClose}
            className="lg:hidden fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
          />

          <motion.div
            key="tab-shortcut-sheet"
            role="menu"
            aria-label={`${title} shortcuts`}
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.2, ease: MENU_EASE }}
            className="lg:hidden fixed bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.5rem)] inset-x-4 mx-auto max-w-[340px] z-50 rounded-3xl border border-border-button-default bg-background-primary-default/95 backdrop-blur-2xl p-3 shadow-2xl space-y-1"
          >
            <div className="px-3 py-1 flex items-center justify-between border-b border-separator-border">
              <span className="text-[10px] font-black uppercase tracking-wider text-text-tertiary">
                {title} Shortcuts
              </span>
              <button
                type="button"
                onClick={onClose}
                className="text-[11px] font-semibold text-text-tertiary hover:text-text-primary px-2 py-0.5 cursor-pointer"
              >
                Close
              </button>
            </div>

            {shortcuts.map((item) => (
              <Link
                key={item.href + item.label}
                href={item.href}
                role="menuitem"
                onClick={() => {
                  triggerHaptic("light");
                  onClose();
                }}
                className="flex items-center justify-between min-h-[44px] px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-text-primary hover:bg-background-secondary-default active:scale-[0.98] transition"
              >
                <span>{item.label}</span>
                {Boolean(item.badge && item.badge > 0) && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[10px] font-black flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
