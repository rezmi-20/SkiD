"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createSupportTicket } from "@/lib/actions/support";
import { SUPPORT_CATEGORIES, SUPPORT_PRIORITIES } from "@/lib/support-constants";
import {
  RiCustomerService2Line,
  RiFolderUploadLine,
  RiCloseLine,
  RiFileTextLine,
  RiCheckDoubleLine,
  RiAlertLine,
  RiSendPlane2Fill,
  RiInformationLine,
} from "@remixicon/react";
import { cx } from "@/utils/cx";
import { useLanguage } from "@/context/LanguageContext";

interface SupportCreateFormProps {
  role: "client" | "worker";
  jobs: Array<{ id: string; title: string; status: string }>;
  contracts: Array<{ id: string; status: string; payment_amount: number; job_title: string }>;
}

export default function SupportCreateForm({ role, jobs = [], contracts = [] }: SupportCreateFormProps) {
  const { t, tEnum } = useLanguage();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const activeJobs = jobs;
  const activeContracts = contracts;

  // Form fields
  const [category, setCategory] = useState<string>("payment_inquiry");
  const [priority, setPriority] = useState<string>("normal");
  const [subject, setSubject] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [relatedType, setRelatedType] = useState<"none" | "job" | "contract">(
    activeContracts.length > 0 ? "contract" : activeJobs.length > 0 ? "job" : "none"
  );
  const [selectedJobId, setSelectedJobId] = useState<string>(activeJobs[0]?.id || "");
  const [selectedContractId, setSelectedContractId] = useState<string>(activeContracts[0]?.id || "");

  // Attachment state
  const [uploading, setUploading] = useState(false);
  const [attachment, setAttachment] = useState<{
    url: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
  } | null>(null);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/private-upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || t("support.form.errUpload"));
      }

      const data = await res.json();
      setAttachment({
        url: data.url,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        fileSize: file.size,
      });
    } catch (err: any) {
      setError(err.message || t("support.form.errUpload"));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!subject.trim()) {
      setError(t("support.form.errSubject"));
      return;
    }
    if (!description.trim()) {
      setError(t("support.form.errDescription"));
      return;
    }

    startTransition(async () => {
      try {
        const result = await createSupportTicket({
          category: category as any,
          priority: priority as any,
          subject: subject.trim(),
          description: description.trim(),
          relatedJobId: relatedType === "job" ? selectedJobId || null : null,
          relatedContractId: relatedType === "contract" ? selectedContractId || null : null,
          relatedPaymentId: null,
          attachment: attachment
            ? {
                url: attachment.url,
                fileName: attachment.fileName,
                mimeType: attachment.mimeType,
                fileSize: attachment.fileSize,
              }
            : null,
        });

        if (!result.success) {
          setError(result.error || t("support.form.errSubmit"));
          return;
        }

        router.push(`/${role}/support/${result.ticketId}`);
      } catch (err: any) {
        setError(err.message || t("disputes.upload.errUnexpected"));
      }
    });
  }

  return (
    <div className="space-y-4">

      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 space-y-6 shadow-xs"
      >
        {error && (
          <div className="flex items-center gap-3 rounded-2xl border border-chart-5/30 bg-chart-5/10 p-4 text-caption-1-semibold text-chart-5">
            <RiAlertLine className="size-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Category & Priority Grid */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
              {t("support.form.category")}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-2xl border border-border-button-default bg-background-secondary-default p-3.5 text-body-medium text-text-primary focus:border-accent-500 focus:outline-none transition-colors"
            >
              {SUPPORT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {tEnum("support.cat", cat)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
              {t("support.form.urgency")}
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full rounded-2xl border border-border-button-default bg-background-secondary-default p-3.5 text-body-medium text-text-primary focus:border-accent-500 focus:outline-none transition-colors"
            >
              {SUPPORT_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {t("support.prioritySuffix", { priority: tEnum("support.priority", p) })}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Subject */}
        <div className="space-y-1.5">
          <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
            {t("support.form.subject")}
          </label>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={t("support.form.subjectPlaceholder")}
            className="w-full rounded-2xl border border-border-button-default bg-background-secondary-default px-4 py-3.5 text-body-medium text-text-primary placeholder:text-text-placeholder focus:border-accent-500 focus:outline-none transition-colors"
          />
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
            {t("support.form.description")}
          </label>
          <textarea
            rows={5}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("support.form.descriptionPlaceholder")}
            className="w-full rounded-2xl border border-border-button-default bg-background-secondary-default p-4 text-body-medium text-text-primary placeholder:text-text-placeholder focus:border-accent-500 focus:outline-none transition-colors leading-relaxed"
          />
          <p className="text-[11px] text-text-tertiary">{t("support.privacyWarning")}</p>
        </div>

        {/* Link to Related Record */}
        <div className="space-y-3 rounded-2xl border border-border-button-default bg-background-secondary-default p-5">
          <span className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-primary">
            {t("support.form.linkSection")}
          </span>

          <div className="flex flex-wrap gap-4 text-caption-1-semibold">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="relatedType"
                checked={relatedType === "none"}
                onChange={() => setRelatedType("none")}
                className="accent-accent-600"
              />
              <span>{t("support.form.generalInquiry")}</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="relatedType"
                checked={relatedType === "contract"}
                onChange={() => setRelatedType("contract")}
                className="accent-accent-600"
              />
              <span>{t("support.form.linkedContract", { count: activeContracts.length })}</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="relatedType"
                checked={relatedType === "job"}
                onChange={() => setRelatedType("job")}
                className="accent-accent-600"
              />
              <span>{t("support.form.linkedJob", { count: activeJobs.length })}</span>
            </label>
          </div>

          {relatedType === "contract" && (
            <select
              value={selectedContractId}
              onChange={(e) => setSelectedContractId(e.target.value)}
              className="w-full rounded-xl border border-border-button-default bg-background-primary-default p-3 text-caption-1-semibold text-text-primary focus:border-accent-500 focus:outline-none"
            >
              {activeContracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.job_title} · {t("disputes.form.statusLabel")} {tEnum("enum.status", c.status)} ({Number(c.payment_amount).toLocaleString()} ETB)
                </option>
              ))}
            </select>
          )}

          {relatedType === "job" && (
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="w-full rounded-xl border border-border-button-default bg-background-primary-default p-3 text-caption-1-semibold text-text-primary focus:border-accent-500 focus:outline-none"
            >
              {activeJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} · {t("disputes.form.statusLabel")} {tEnum("enum.status", j.status)}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Attachment Upload */}
        <div className="space-y-2">
          <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
            {t("support.form.attachmentLabel")}
          </label>

          {attachment ? (
            <div className="flex items-center justify-between rounded-2xl border border-accent-500/30 bg-accent-500/10 p-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="size-9 rounded-xl bg-accent-500/20 text-accent-700 dark:text-accent-300 flex items-center justify-center shrink-0">
                  <RiFileTextLine className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-caption-1-semibold font-bold text-text-primary truncate">
                    {attachment.fileName}
                  </p>
                  <p className="text-[11px] text-text-tertiary">
                    {(attachment.fileSize / 1024).toFixed(0)} KB · {attachment.mimeType}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="size-8 rounded-full flex items-center justify-center text-text-tertiary hover:text-chart-5 hover:bg-background-primary-default transition"
              >
                <RiCloseLine className="size-4" />
              </button>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-button-default p-6 text-center cursor-pointer hover:border-accent-500 transition bg-background-secondary-default">
              {uploading ? (
                <div className="size-5 rounded-full border-2 border-accent-600 border-t-transparent animate-spin" />
              ) : (
                <>
                  <RiFolderUploadLine className="size-6 text-text-tertiary" />
                  <span className="text-caption-1-semibold text-text-primary font-bold">
                    {t("support.form.clickAttach")}
                  </span>
                  <span className="text-[11px] text-text-tertiary">{t("support.form.fileHint")}</span>
                </>
              )}
              <input
                type="file"
                disabled={uploading}
                onChange={handleFileUpload}
                accept="image/png,image/jpeg,image/webp,application/pdf"
                className="hidden"
              />
            </label>
          )}
        </div>

        {/* Buttons */}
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
            disabled={isPending || uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-accent-600 px-6 py-3 text-caption-1-semibold font-bold uppercase tracking-wider text-white shadow-xs hover:bg-accent-700 active:scale-98 transition disabled:opacity-50"
          >
            <RiSendPlane2Fill className="size-4" />
            <span>{isPending ? t("support.form.submitting") : t("support.form.submit")}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
