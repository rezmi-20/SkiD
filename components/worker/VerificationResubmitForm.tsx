"use client";

import { useState, useRef } from "react";
import { resubmitVerification } from "@/lib/actions/profile";
import { prepareFaydaDocumentUpload } from "@/lib/fayda-client-upload";
import { useLanguage } from "@/context/LanguageContext";
import { CheckCircle2, UploadCloud, FileCheck, IdCard, AlertCircle, Send, Loader2, Eye, EyeOff } from "lucide-react";

export default function VerificationResubmitForm({
  mode = "resubmit",
  onSubmitted,
}: {
  mode?: "complete" | "resubmit" | "reverify";
  onSubmitted?: () => void;
}) {
  const { t } = useLanguage();
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [finNumber, setFinNumber] = useState("");
  const [showFin, setShowFin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);
    setFileName(file.name);

    try {
      const prepared = await prepareFaydaDocumentUpload(file);
      if (!prepared.ok) {
        setError(prepared.error || t("verification.resubmit.err_upload_fail"));
        setFileName(null);
        setUploadedUrl(null);
        return;
      }
      setUploadedUrl(prepared.dataUrl);
      setFileName(prepared.fileName);
    } catch {
      setError(t("verification.resubmit.err_conn"));
      setFileName(null);
      setUploadedUrl(null);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async () => {
    if (!uploadedUrl) {
      setError(t("verification.resubmit.err_no_doc"));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await resubmitVerification(uploadedUrl, finNumber);
      if (result.success) {
        setSuccess(true);
        onSubmitted?.();
      } else {
        setError(result.error || t("verification.resubmit.err_sub_fail"));
      }
    } catch {
      setError(t("contract.new.err_unexpected"));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="flex flex-col items-center gap-4 p-6 bg-green-500/10 border border-green-500/20 rounded-2xl text-center">
        <div className="w-12 h-12 bg-green-400/20 rounded-2xl flex items-center justify-center">
          <CheckCircle2 className="h-7 w-7 text-green-400" />
        </div>
        <div>
          <p className="text-green-400 font-black text-sm">{t("verification.resubmit.success_title")}</p>
          <p className="text-zinc-500 text-xs mt-1 leading-relaxed">
            {t("verification.resubmit.success_desc")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-1">
        <UploadCloud className="h-4 w-4 text-rose-500" />
        <p className="text-xs font-black text-foreground uppercase tracking-widest">
          {mode === "complete" ? t("profile.completeFayda") : mode === "reverify" ? t("verification.reverify.title") : t("verification.resubmit.title")}
        </p>
      </div>

      {/* Drop / Click Zone */}
      <div className="space-y-2">
        <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          {t("verification.resubmit.fin_label")}
        </label>
        <div className="relative">
          <input
            type={showFin ? "text" : "password"}
            inputMode="numeric"
            autoComplete="off"
            maxLength={12}
            value={finNumber}
            onChange={(event) => {
              setError(null);
              setFinNumber(event.target.value.replace(/\D/g, "").slice(0, 12));
            }}
            placeholder={t("verification.resubmit.fin_placeholder")}
            className="h-12 w-full rounded-2xl border border-border bg-background pl-4 pr-12 text-sm font-bold text-foreground placeholder:text-muted-foreground outline-none focus:border-rose-500"
          />
          <button
            type="button"
            onClick={() => setShowFin((v) => !v)}
            aria-label={showFin ? t("settings.hideFin") : t("settings.showFin")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            {showFin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Drop / Click Zone */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading}
        className={`w-full border border-dashed rounded-2xl p-5 flex flex-col items-center gap-3 transition-all ${
          uploadedUrl
            ? "border-emerald-500/40 bg-emerald-500/10"
            : "border-border bg-muted/40 hover:border-foreground/30 hover:bg-muted/70"
        } disabled:opacity-60`}
      >
        {uploading ? (
          <>
            <Loader2 className="w-8 h-8 text-muted-foreground animate-spin" />
            <p className="text-xs text-muted-foreground">{t("verification.resubmit.uploading")}</p>
          </>
        ) : uploadedUrl ? (
          <>
            <FileCheck className="h-8 w-8 text-emerald-500" />
            <div className="text-center">
              <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{t("verification.resubmit.ready")}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5 truncate max-w-[200px]">{fileName}</p>
            </div>
            <p className="text-[10px] text-muted-foreground">{t("verification.resubmit.change")}</p>
          </>
        ) : (
          <>
            <IdCard className="h-8 w-8 text-muted-foreground" />
            <div className="text-center">
              <p className="text-xs font-bold text-foreground">{t("verification.resubmit.upload_prompt")}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{t("verification.resubmit.file_specs")}</p>
            </div>
          </>
        )}
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,application/pdf"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Error */}
      {error && (
        <p className="text-xs text-red-400 font-medium flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </p>
      )}

      {/* Submit */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!uploadedUrl || finNumber.length !== 12 || submitting}
        className="w-full h-12 bg-red-500 hover:bg-red-400 text-white rounded-2xl font-black text-sm transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 text-white animate-spin" />
            <span>{t("verification.resubmit.submitting")}</span>
          </>
        ) : (
          <>
            <Send className="h-4 w-4" />
            <span>{mode === "complete" ? t("profile.completeFayda") : mode === "reverify" ? t("verification.reverify.btn") : t("verification.resubmit.btn")}</span>
          </>
        )}
      </button>
    </div>
  );
}
