"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  Film,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Plus,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

type Props = {
  disputeId: string;
  action: (formData: FormData) => Promise<{ success: boolean; error?: string; status?: number } | void>;
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DisputeEvidenceUploadForm({ disputeId, action }: Props) {
  const { t } = useLanguage();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [uploadingCategory, setUploadingCategory] = useState<"photo" | "video" | "pdf" | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form values
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [evidenceName, setEvidenceName] = useState("");
  const [evidenceMime, setEvidenceMime] = useState("image/png");
  const [evidenceSize, setEvidenceSize] = useState(1024);
  const [selectedCategory, setSelectedCategory] = useState<"photo" | "video" | "pdf">("photo");

  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setEvidenceUrl("");
    setEvidenceName("");
    setError(null);
    setSuccess(null);
    setUploadingCategory(null);
    if (photoInputRef.current) photoInputRef.current.value = "";
    if (videoInputRef.current) videoInputRef.current.value = "";
    if (pdfInputRef.current) pdfInputRef.current.value = "";
  };

  const handleFileSelect = async (category: "photo" | "video" | "pdf", file?: File) => {
    if (!file) return;
    setError(null);
    setSuccess(null);

    const mime = file.type || "application/octet-stream";

    if (category === "photo") {
      if (!mime.startsWith("image/")) {
        setError(t("disputes.upload.errPhotoType"));
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setError(t("disputes.upload.errPhotoSize"));
        return;
      }
    } else if (category === "video") {
      if (!mime.startsWith("video/")) {
        setError(t("disputes.upload.errVideoType"));
        return;
      }
      if (file.size > 35 * 1024 * 1024) {
        setError(t("disputes.upload.errVideoSize"));
        return;
      }
    } else if (category === "pdf") {
      if (mime !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        setError(t("disputes.upload.errPdfType"));
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        setError(t("disputes.upload.errPdfSize"));
        return;
      }
    }

    const cleanedName = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");
    setEvidenceName(cleanedName);
    setEvidenceMime(category === "pdf" ? "application/pdf" : mime);
    setEvidenceSize(file.size);
    setSelectedCategory(category);

    setUploadingCategory(category);
    try {
      let uploadedUrl = "";
      const signRes = await fetch("/api/private-upload/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mimeType: category === "pdf" ? "application/pdf" : file.type,
          fileSize: file.size,
          fileName: file.name,
        }),
      });

      if (signRes.ok) {
        try {
          const signed = await signRes.json();
          const cloudForm = new FormData();
          cloudForm.append("file", file);
          for (const [key, value] of Object.entries(signed.params as Record<string, string | number>)) {
            cloudForm.append(key, String(value));
          }
          cloudForm.append("api_key", signed.apiKey);
          cloudForm.append("signature", signed.signature);
          const directRes = await fetch(
            `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/${signed.resourceType}/upload`,
            { method: "POST", body: cloudForm },
          );
          if (directRes.ok) {
            const directData = await directRes.json();
            if (typeof directData.secure_url === "string" && directData.secure_url) {
              uploadedUrl = directData.secure_url;
            }
          }
        } catch {
          // fallback below
        }
      }

      if (!uploadedUrl) {
        const body = new FormData();
        body.append("file", file);

        const res = await fetch("/api/private-upload", {
          method: "POST",
          body,
          signal: AbortSignal.timeout(45000),
        });

        const data = await res.json().catch(() => null);
        if (res.ok && data?.url) {
          uploadedUrl = data.url;
        } else {
          setError(data?.error || t("disputes.upload.errUploadFailed"));
          return;
        }
      }

      setEvidenceUrl(uploadedUrl);
      setSuccess(t("disputes.upload.fileReady"));
    } catch {
      setError(t("disputes.upload.errTimeout"));
    } finally {
      setUploadingCategory(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    if (!evidenceUrl.trim()) {
      setError(t("disputes.upload.errChooseFirst"));
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("disputeId", disputeId);
      formData.append("evidenceUrl", evidenceUrl.trim());
      formData.append("fileName", evidenceName.trim() || "Uploaded Evidence");
      formData.append("mimeType", evidenceMime);
      formData.append("fileSize", String(evidenceSize));

      const result = await action(formData);
      if (result && !result.success) {
        setError(result.error || t("disputes.upload.errAttachFailed"));
        setSubmitting(false);
        return;
      }

      setSuccess(t("disputes.upload.attachedSuccess"));
      setTimeout(() => {
        setIsOpen(false);
        resetForm();
        router.refresh();
      }, 700);
    } catch (err: any) {
      setError(err?.message || t("disputes.upload.errUnexpected"));
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          resetForm();
          setIsOpen(true);
        }}
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-2 text-xs font-bold text-foreground hover:bg-accent/60 transition-colors shadow-xs"
      >
        <Plus className="h-3.5 w-3.5 text-primary" />
        {t("disputes.upload.button")}
      </button>
    );
  }

  return (
    <div className="rounded-md border border-border/80 bg-card p-4 space-y-4 shadow-2xs">
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
            {t("disputes.upload.title")}
          </h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {t("disputes.upload.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            resetForm();
          }}
          className="text-muted-foreground hover:text-foreground p-1 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive/10 p-2.5 text-xs text-destructive font-semibold">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-500/20 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* 3 Upload Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {/* 1. Photo */}
        <div className="rounded-md border border-border/90 bg-muted/20 p-3 flex flex-col justify-between space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="rounded-md bg-emerald-500/10 p-1.5 text-emerald-700 dark:text-emerald-300">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-foreground">{t("disputes.upload.photo")}</p>
              <p className="text-[10px] text-muted-foreground">{t("disputes.upload.photoHint")}</p>
            </div>
          </div>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => handleFileSelect("photo", e.target.files?.[0])}
            disabled={uploadingCategory !== null || submitting}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            disabled={uploadingCategory !== null || submitting}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-bold text-foreground hover:bg-accent/60 transition-colors disabled:opacity-50"
          >
            {uploadingCategory === "photo" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                {t("disputes.upload.uploading")}
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {t("disputes.upload.choosePhoto")}
              </>
            )}
          </button>
        </div>

        {/* 2. Video */}
        <div className="rounded-md border border-border/90 bg-muted/20 p-3 flex flex-col justify-between space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="rounded-md bg-blue-500/10 p-1.5 text-blue-700 dark:text-blue-300">
              <Film className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-foreground">{t("disputes.upload.video")}</p>
              <p className="text-[10px] text-muted-foreground">{t("disputes.upload.videoHint")}</p>
            </div>
          </div>
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/ogg"
            onChange={(e) => handleFileSelect("video", e.target.files?.[0])}
            disabled={uploadingCategory !== null || submitting}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            disabled={uploadingCategory !== null || submitting}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-bold text-foreground hover:bg-accent/60 transition-colors disabled:opacity-50"
          >
            {uploadingCategory === "video" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                {t("disputes.upload.uploading")}
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                {t("disputes.upload.chooseVideo")}
              </>
            )}
          </button>
        </div>

        {/* 3. PDF Document */}
        <div className="rounded-md border border-border/90 bg-muted/20 p-3 flex flex-col justify-between space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="rounded-md bg-amber-500/10 p-1.5 text-amber-700 dark:text-amber-300">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-foreground">{t("disputes.upload.document")}</p>
              <p className="text-[10px] text-muted-foreground">{t("disputes.upload.pdfHint")}</p>
            </div>
          </div>
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => handleFileSelect("pdf", e.target.files?.[0])}
            disabled={uploadingCategory !== null || submitting}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            disabled={uploadingCategory !== null || submitting}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-bold text-foreground hover:bg-accent/60 transition-colors disabled:opacity-50"
          >
            {uploadingCategory === "pdf" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                {t("disputes.upload.uploading")}
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                {t("disputes.upload.choosePdf")}
              </>
            )}
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 pt-1">
        {evidenceUrl && (
          <div className="rounded-md bg-muted/40 p-3 border border-border/70 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-foreground">{t("disputes.upload.selectedReady")}</span>
              <span className="text-muted-foreground">{formatBytes(evidenceSize)}</span>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                {t("disputes.upload.titleLabel")}
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={evidenceName}
                onChange={(e) => setEvidenceName(e.target.value)}
                placeholder={t("disputes.upload.titlePlaceholder")}
                disabled={submitting}
                className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary focus:border-primary"
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={uploadingCategory !== null || submitting || !evidenceUrl}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-bold uppercase tracking-wider text-primary-foreground hover:opacity-90 disabled:opacity-50 disabled:pointer-events-none transition-opacity shadow-xs"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("disputes.upload.attaching")}
              </>
            ) : (
              t("disputes.upload.attach")
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              resetForm();
            }}
            disabled={submitting}
            className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-muted-foreground hover:bg-muted transition-colors"
          >
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}
