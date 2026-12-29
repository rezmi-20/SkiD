"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiCloseLine, RiExternalLinkLine, RiFileTextLine, RiScales3Line, RiShieldCheckFill } from "@remixicon/react";
import { useLanguage } from "@/context/LanguageContext";

export function ContractTermsModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={t("terms.title")}
    >
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-3xl border border-border-button-default bg-background-primary-default text-text-primary shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-separator-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <RiScales3Line className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-body-medium font-black text-text-primary truncate">
                {t("terms.title")}
              </h3>
              <p className="text-[11px] text-text-tertiary truncate">
                {t("terms.effective")} • {t("terms.sec4.title")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close terms"
            className="p-2 rounded-xl text-text-secondary hover:text-text-primary hover:bg-background-secondary-default transition cursor-pointer"
          >
            <RiCloseLine className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Contract Clauses */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs sm:text-sm text-text-secondary leading-relaxed">
          <section className="space-y-2">
            <h4 className="font-black text-text-primary flex items-center gap-2">
              <RiShieldCheckFill className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>1. {t("terms.sec1.title")}</span>
            </h4>
            <p>{t("terms.sec1.body")}</p>
          </section>

          <section className="space-y-2 rounded-2xl border border-border-button-default bg-background-secondary-default p-4">
            <h4 className="font-black text-text-primary">
              2. {t("terms.sec4.title")}
            </h4>
            <p>{t("terms.sec4.intro")}</p>
            <ul className="list-disc list-inside space-y-1.5 text-xs">
              <li>{t("terms.sec4.li1")}</li>
              <li>{t("terms.sec4.li2")}</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h4 className="font-black text-text-primary">
              3. {t("terms.sec5.title")}
            </h4>
            <p>{t("terms.sec5.intro")}</p>
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs space-y-1">
              <p className="font-bold text-emerald-700 dark:text-emerald-300">{t("terms.sec5.boxTitle")}</p>
              <p>{t("terms.sec5.boxBody")}</p>
            </div>
          </section>

          <section className="space-y-2">
            <h4 className="font-black text-text-primary">
              4. {t("terms.sec6.title")}
            </h4>
            <p>{t("terms.sec6.intro")}</p>
            <ul className="list-disc list-inside space-y-1 text-xs">
              <li>{t("terms.sec6.li1")}</li>
              <li>{t("terms.sec6.li2")}</li>
              <li>{t("terms.sec6.li3")}</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h4 className="font-black text-text-primary">
              5. {t("terms.sec7.title")}
            </h4>
            <p>{t("terms.sec7.intro")}</p>
            <ul className="list-disc list-inside space-y-1 text-xs">
              <li>{t("terms.sec7.li1")}</li>
              <li>{t("terms.sec7.li2")}</li>
              <li>{t("terms.sec7.li3")}</li>
              <li>{t("terms.sec7.li4")}</li>
            </ul>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-separator-border bg-background-secondary-default/50 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/terms#contract-terms"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            <RiFileTextLine className="w-4 h-4" />
            <span>Open Full Terms Page (/terms)</span>
            <RiExternalLinkLine className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-bold hover:opacity-90 transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function ContractTermsLink({
  className = "",
  label = "Read Full DireSkill Contract Terms",
}: {
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className={`flex flex-wrap items-center gap-3 text-xs ${className}`}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
        >
          <RiFileTextLine className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </button>
        <Link
          href="/terms#contract-terms"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-tertiary hover:text-text-primary hover:underline"
        >
          <span>Open in new tab</span>
          <RiExternalLinkLine className="w-3 h-3" />
        </Link>
      </div>
      <ContractTermsModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}
