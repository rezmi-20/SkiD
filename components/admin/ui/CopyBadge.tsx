"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

interface CopyBadgeProps {
  value: string;
  display?: string;
  label?: string;
  className?: string;
}

export function CopyBadge({ value, display, label, className = "" }: CopyBadgeProps) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? t("adminExtra.common.copied") : label ? t("adminExtra.common.copyWithLabel", { label }) : t("adminExtra.common.copyToClipboard")}
      className={`group/copy inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-mono tabular-nums transition-colors duration-125 border ${
        copied
          ? "border-success/40 bg-success/10 text-success"
          : "border-transparent hover:border-border hover:bg-secondary text-muted-foreground hover:text-foreground"
      } ${className}`}
    >
      <span className="truncate max-w-[140px]">{display ?? value}</span>
      {copied ? (
        <Check className="w-3 h-3 text-success shrink-0" />
      ) : (
        <Copy className="w-3 h-3 opacity-50 group-hover/copy:opacity-100 shrink-0 transition-opacity duration-125" />
      )}
    </button>
  );
}
