"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createDispute } from "@/lib/actions/disputes";
import { DISPUTE_CATEGORIES, DISPUTE_REQUESTED_RESOLUTIONS } from "@/lib/dispute-constants";
import { sanitizeDigitsOnly } from "@/lib/input-validation";
import {
  RiScales3Line,
  RiShieldFlashLine,
  RiAlertLine,
  RiCheckDoubleLine,
  RiArrowRightLine,
  RiFolderUploadLine,
  RiInformationLine,
} from "@remixicon/react";
import { useLanguage } from "@/context/LanguageContext";
import { cx } from "@/utils/cx";

const DEMO_ELIGIBLE_JOBS = [
  { id: "demo-job-1", title: "Complete Residential Rewiring - Bole", status: "completed", has_active_dispute: false },
  { id: "demo-job-2", title: "Master Bathroom Plumbing & Drain Fixtures - Piassa", status: "in_progress", has_active_dispute: false },
  { id: "demo-job-3", title: "Commercial Satellite Dish & LNB Alignment - Kazanchis", status: "completed", has_active_dispute: false },
];

export default function DisputeCreateForm({
  jobs = [],
  role,
  initialJobId,
}: {
  jobs: any[];
  role: "client" | "worker";
  initialJobId?: string;
}) {
  const { t, tEnum } = useLanguage();
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [uploadedEvidence, setUploadedEvidence] = useState<{
    url: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
  } | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  const handleQuickEvidenceUpload = async (file?: File) => {
    if (!file) return;
    setMessage(null);
    setUploadingFile(true);
    try {
      let url = "";
      const signRes = await fetch("/api/private-upload/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mimeType: file.type, fileSize: file.size, fileName: file.name }),
      });
      if (signRes.ok) {
        try {
          const signed = await signRes.json();
          const cloudForm = new FormData();
          cloudForm.append("file", file);
          for (const [k, v] of Object.entries(signed.params as Record<string, string | number>)) {
            cloudForm.append(k, String(v));
          }
          cloudForm.append("api_key", signed.apiKey);
          cloudForm.append("signature", signed.signature);
          const directRes = await fetch(
            `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/${signed.resourceType}/upload`,
            { method: "POST", body: cloudForm },
          );
          if (directRes.ok) {
            const directJson = await directRes.json();
            if (typeof directJson.secure_url === "string") url = directJson.secure_url;
          }
        } catch {
          // fallback below
        }
      }
      if (!url) {
        const fd = new FormData();
        fd.append("file", file);
        const upRes = await fetch("/api/private-upload", { method: "POST", body: fd });
        const upJson = await upRes.json().catch(() => null);
        if (!upRes.ok || !upJson?.url) {
          setMessage(upJson?.error || "Could not upload evidence file.");
          return;
        }
        url = upJson.url;
      }
      setUploadedEvidence({
        url,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        fileSize: file.size,
      });
    } finally {
      setUploadingFile(false);
    }
  };

  const isDemo = jobs.length === 0;
  const activeJobs = isDemo ? DEMO_ELIGIBLE_JOBS : jobs;

  function submit(formData: FormData) {
    setMessage(null);
    const selectedJob = String(formData.get("jobId") || "");

    // If using sample demo jobs, navigate directly to interactive demo dispute review
    if (selectedJob.startsWith("demo-job") || isDemo) {
      startTransition(async () => {
        await new Promise((r) => setTimeout(r, 600));
        router.push(`/${role}/disputes/demo`);
      });
      return;
    }

    const evidenceUrl = uploadedEvidence?.url || String(formData.get("evidenceUrl") || "").trim();
    startTransition(async () => {
      const result = await createDispute({
        jobId: selectedJob,
        category: String(formData.get("category") || "") as any,
        title: String(formData.get("title") || ""),
        description: String(formData.get("description") || ""),
        requestedResolution: String(formData.get("requestedResolution") || "") as any,
        evidence: evidenceUrl
          ? [
              {
                url: evidenceUrl,
                fileName: uploadedEvidence?.fileName || String(formData.get("evidenceName") || "Evidence"),
                mimeType: uploadedEvidence?.mimeType || String(formData.get("evidenceMime") || "image/png"),
                fileSize: uploadedEvidence?.fileSize || Number(formData.get("evidenceSize") || 1),
              },
            ]
          : [],
      });
      if (result.success && result.disputeId) {
        router.push(`/${role}/disputes/${result.disputeId}`);
        return;
      }
      setMessage(result.error || t("disputes.form.createError"));
    });
  }

  return (
    <div className="space-y-4">
      {isDemo && (
        <div className="rounded-2xl border border-accent-500/30 bg-accent-500/10 p-3.5 flex items-center justify-between gap-3 text-caption-1-semibold text-text-primary">
          <div className="flex items-center gap-2">
            <RiInformationLine className="size-4 text-accent-600 shrink-0" />
            <span>
              {t("disputes.form.previewBanner")}
            </span>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent-600 text-white shrink-0">
            {t("common.previewMode")}
          </span>
        </div>
      )}

      <form
        action={submit}
        className="space-y-6 rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 shadow-xs"
      >
        {message && (
          <div className="flex items-start gap-3 rounded-2xl border border-chart-5/30 bg-chart-5/10 p-4 text-caption-1-semibold text-chart-5">
            <RiAlertLine className="size-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">{t("disputes.form.submissionNotice")}</p>
              <p className="text-body-2-regular mt-0.5">{message}</p>
            </div>
          </div>
        )}

        {/* Milestone Protection Informational Strip */}
        <div className="flex items-start gap-3 rounded-2xl border border-chart-4/30 bg-chart-4/10 p-4 text-text-primary">
          <RiShieldFlashLine className="size-5 text-chart-4 shrink-0 mt-0.5" />
          <div className="space-y-1 text-caption-1-semibold">
            <p className="font-bold">{t("disputes.form.safeHarbourTitle")}</p>
            <p className="text-body-2-regular text-text-secondary leading-relaxed">
              {t("disputes.form.safeHarbourDesc")}
            </p>
          </div>
        </div>

        {/* Eligible Job Select */}
        <div className="space-y-1.5">
          <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
            {t("disputes.form.relatedJob")}
          </label>
          <select
            name="jobId"
            required
            defaultValue={initialJobId || activeJobs[0]?.id || ""}
            className="w-full rounded-xl border border-border-button-default bg-background-secondary-default p-3.5 text-body-medium text-text-primary focus:border-accent-500 focus:outline-none transition-colors"
          >
            <option value="">{t("disputes.form.selectJob")}</option>
            {activeJobs.map((job) => (
              <option key={job.id} value={job.id} disabled={job.has_active_dispute}>
                {job.title} · {t("disputes.form.statusLabel")} {tEnum("enum.status", job.status)}
                {job.has_active_dispute ? ` ${t("disputes.form.activeDisputeTag")}` : ""}
              </option>
            ))}
          </select>
        </div>

        {/* Category & Requested Resolution */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
              {t("disputes.form.category")}
            </label>
            <select
              name="category"
              required
              className="w-full rounded-xl border border-border-button-default bg-background-secondary-default p-3.5 text-body-medium text-text-primary focus:border-accent-500 focus:outline-none transition-colors"
            >
              {DISPUTE_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {tEnum("disputes.cat", value)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
              {t("disputes.form.requestedResolution")}
            </label>
            <select
              name="requestedResolution"
              required
              className="w-full rounded-xl border border-border-button-default bg-background-secondary-default p-3.5 text-body-medium text-text-primary focus:border-accent-500 focus:outline-none transition-colors"
            >
              {DISPUTE_REQUESTED_RESOLUTIONS.map((value) => (
                <option key={value} value={value}>
                  {tEnum("disputes.res", value)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Short Summary Title */}
        <div className="space-y-1.5">
          <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
            {t("disputes.form.caseSummaryTitle")}
          </label>
          <input
            name="title"
            required
            maxLength={160}
            placeholder={t("disputes.form.caseSummaryPlaceholder")}
            className="w-full rounded-xl border border-border-button-default bg-background-secondary-default px-4 py-3 text-body-medium text-text-primary placeholder:text-text-placeholder focus:border-accent-500 focus:outline-none transition-colors"
          />
        </div>

        {/* Detailed Explanation */}
        <div className="space-y-1.5">
          <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
            {t("disputes.form.description")}
          </label>
          <textarea
            name="description"
            required
            rows={5}
            placeholder={t("disputes.form.descriptionPlaceholder")}
            className="w-full rounded-xl border border-border-button-default bg-background-secondary-default p-4 text-body-medium text-text-primary placeholder:text-text-placeholder focus:border-accent-500 focus:outline-none transition-colors leading-relaxed"
          />
        </div>

        {/* Evidence Attachments */}
        <div className="space-y-3 rounded-2xl border border-border-button-default bg-background-secondary-default p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RiFolderUploadLine className="size-4 text-accent-600" />
              <span className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-primary">
                {t("disputes.form.initialEvidence")}
              </span>
            </div>
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default px-3 py-1.5 text-[11px] font-bold text-text-primary hover:bg-background-secondary-hover cursor-pointer transition">
              <span>{uploadingFile ? "Uploading..." : uploadedEvidence ? `Attached: ${uploadedEvidence.fileName}` : "Upload Photo / Video / PDF"}</span>
              <input
                type="file"
                accept="image/*,video/*,application/pdf"
                disabled={uploadingFile}
                onChange={(e) => handleQuickEvidenceUpload(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-bold uppercase text-text-tertiary">{t("disputes.form.evidenceUrl")}</label>
              <input
                name="evidenceUrl"
                placeholder={t("disputes.form.evidenceUrlPlaceholder")}
                className="w-full rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2.5 text-caption-1-semibold text-text-primary placeholder:text-text-placeholder focus:border-accent-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase text-text-tertiary">{t("disputes.form.format")}</label>
              <select
                name="evidenceMime"
                className="w-full rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2.5 text-caption-1-semibold text-text-primary focus:border-accent-500 focus:outline-none"
              >
                <option value="image/png">{t("disputes.form.formatPng")}</option>
                <option value="image/jpeg">{t("disputes.form.formatJpeg")}</option>
                <option value="image/webp">{t("disputes.form.formatWebp")}</option>
                <option value="application/pdf">{t("disputes.form.formatPdf")}</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase text-text-tertiary">{t("disputes.form.approxSize")}</label>
              <input
                name="evidenceSize"
                type="text"
                inputMode="numeric"
                defaultValue={1500000}
                onInput={(e) => {
                  e.currentTarget.value = sanitizeDigitsOnly(e.currentTarget.value, 10);
                }}
                className="w-full rounded-xl border border-border-button-default bg-background-primary-default px-3 py-2.5 text-caption-1-semibold text-text-primary focus:border-accent-500 focus:outline-none"
              />
            </div>
          </div>
          <input type="hidden" name="evidenceName" value="Initial Dispute Evidence" />
        </div>

        {/* Submit Button */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-xl border border-border-button-default px-5 py-3 text-caption-1-semibold font-bold text-text-secondary hover:text-text-primary transition"
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-accent-600 px-6 py-3 text-caption-1-semibold font-bold uppercase tracking-wider text-white shadow-xs hover:bg-accent-700 active:scale-98 transition disabled:opacity-50"
          >
            <RiScales3Line className="size-4" />
            <span>{isPending ? t("disputes.form.submitting") : t("disputes.form.submit")}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
