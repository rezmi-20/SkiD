"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createJob } from "@/lib/actions/jobs";
import { getContractSetupStatus } from "@/lib/actions/contract-setup";
import { DIRE_DAWA_DISTRICTS } from "@/lib/dire-dawa-districts";
import { useLanguage } from "@/context/LanguageContext";
import AiAssistPanel from "@/components/ai/AiAssistPanel";
import { sanitizePositiveDecimalInput } from "@/lib/input-validation";
import {
  RiArrowLeftLine,
  RiBriefcaseLine,
  RiShieldCheckFill,
  RiStarFill,
  RiUserLine,
  RiSendPlane2Fill,
  RiCheckDoubleLine,
  RiMapPinLine,
  RiCalendarLine,
  RiChat1Line,
} from "@remixicon/react";

interface WorkerInfo {
  id: string;
  full_name: string;
  avatar_url: string | null;
  skills: string[];
  hourly_rate: number | null;
  avg_rating: string | number;
  availability?: string;
}

export default function SendJobRequestPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const workerId = searchParams.get("workerId") || "";
  const { t } = useLanguage();

  const [worker, setWorker] = useState<WorkerInfo | null>(null);
  const [loadingWorker, setLoadingWorker] = useState(Boolean(workerId));
  const [checkingSetup, setCheckingSetup] = useState(true);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    budget: "",
    location: "",
    requestedDate: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const returnTo = `/client/jobs/new${window.location.search}`;
    getContractSetupStatus(undefined, returnTo)
      .then((status) => {
        if (!status?.completed && status?.setupHref) {
          router.replace(status.setupHref);
          return;
        }
        setCheckingSetup(false);
      })
      .catch(() => setCheckingSetup(false));
  }, [router]);

  useEffect(() => {
    if (!workerId) {
      setLoadingWorker(false);
      return;
    }
    setLoadingWorker(true);
    fetch(`/api/workers/${workerId}`, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error("Artisan not found");
        return r.json();
      })
      .then((d) => setWorker(d.worker || null))
      .catch(() => setWorker(null))
      .finally(() => setLoadingWorker(false));
  }, [workerId]);

  if (checkingSetup) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="size-8 rounded-full border-4 border-accent-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  const isWorkerOffline = String(worker?.availability || "available").toLowerCase() === "offline";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || formData.title.trim().length < 5) {
      setError("Please enter a descriptive job title (at least 5 characters).");
      return;
    }
    if (isWorkerOffline) {
      setError(t("search.offlineBookingBlocked"));
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const parsedBudget = formData.budget ? parseInt(formData.budget, 10) : undefined;
      const result = await createJob({
        title: formData.title.trim(),
        description: formData.description.trim() || undefined,
        budget: parsedBudget && !Number.isNaN(parsedBudget) ? parsedBudget : undefined,
        location: formData.location.trim() || undefined,
        requestedDate: formData.requestedDate || undefined,
        workerId: workerId || undefined,
      });

      if (result.success) {
        setSuccess(true);
        setTimeout(() => {
          router.push("/client/dashboard");
        }, 1600);
      } else {
        if (result.code === "CONTRACT_SETUP_REQUIRED") {
          const target =
            (result as any).setupHref ||
            `/client/contract-setup?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`;
          router.push(target);
          return;
        }
        setError(result.error || "Unable to send job request.");
      }
    } catch {
      setError(t("contract.new.errUnexpected"));
    } finally {
      setSubmitting(false);
    }
  };

  const rating = worker ? Number(worker.avg_rating || 3.5) : 3.5;
  const primarySkill =
    worker?.skills && worker.skills.length > 0 ? worker.skills[0] : t("contract.new.ratePro");

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-24 text-text-primary px-2">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#45BA50]">
            <span>Step 1 of 3 &bull; Job Inquiry</span>
          </div>
          <h1 className="text-title-1-medium text-text-primary tracking-tight">
            Send Job Request
          </h1>
          <p className="text-body-medium text-text-secondary">
            Describe what you need done. The artisan reviews and accepts or declines before you share a meeting location or create a contract.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 rounded-full border border-border-button-default bg-background-secondary-default px-4 py-2 text-caption-1-semibold text-text-secondary hover:text-text-primary transition active:scale-95 shrink-0 cursor-pointer"
        >
          <RiArrowLeftLine className="size-4" />
          <span>{t("contract.new.back")}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-6">
          {loadingWorker ? (
            <div className="h-24 rounded-3xl border border-border-button-default bg-background-primary-default animate-pulse" />
          ) : worker ? (
            <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-5 sm:p-6 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-text-tertiary">
                  {t("contract.new.targetPro")}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    isWorkerOffline
                      ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                      : "bg-emerald-500/15 text-[#45BA50]"
                  }`}
                >
                  {isWorkerOffline ? t("workerDash.offline") : t("workerDash.online")}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <div className="size-14 rounded-2xl bg-background-secondary-default border border-border-button-default overflow-hidden flex items-center justify-center shrink-0">
                  {worker.avatar_url ? (
                    <img src={worker.avatar_url} alt={worker.full_name} className="size-full object-cover" />
                  ) : (
                    <RiUserLine className="size-6 text-text-tertiary" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-title-3-semibold text-text-primary truncate">{worker.full_name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-caption-1-semibold text-accent-600">{primarySkill}</span>
                    <span className="flex items-center gap-1 text-caption-2 text-text-secondary">
                      <RiStarFill className="size-3.5 text-chart-4" />
                      {rating.toFixed(1)}
                    </span>
                  </div>
                </div>
                {worker.hourly_rate && (
                  <div className="text-end shrink-0">
                    <p className="text-title-3-semibold text-accent-600">{worker.hourly_rate} ETB</p>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-text-tertiary">
                      / hr
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          <AiAssistPanel
            mode="job"
            onApplyJobDraft={(draft) =>
              setFormData((current) => ({
                ...current,
                title: draft.title,
                description: draft.description,
              }))
            }
          />

          <form
            onSubmit={handleSubmit}
            className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 sm:p-8 space-y-5 shadow-xs"
          >
            <div className="space-y-1.5">
              <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                <RiBriefcaseLine className="size-4 text-[#45BA50]" />
                <span>Job Title</span>
              </label>
              <input
                type="text"
                required
                minLength={5}
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="e.g., Fix kitchen sink leak and replace shutoff valve"
                className="w-full rounded-2xl border border-border-button-default bg-background-secondary-default px-4 py-3.5 text-body-medium text-text-primary placeholder:text-text-placeholder focus:border-accent-500 focus:outline-none transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
                  Proposed Budget (Optional)
                </label>
                <div className="relative">
                  <span className="absolute start-4 top-1/2 -translate-y-1/2 text-caption-1-semibold font-bold text-accent-600">
                    ETB
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formData.budget}
                    onChange={(e) => setFormData({ ...formData, budget: sanitizePositiveDecimalInput(e.target.value) })}
                    placeholder="e.g., 1500"
                    className="w-full rounded-2xl border border-border-button-default bg-background-secondary-default ps-14 pe-4 py-3.5 text-body-medium text-text-primary placeholder:text-text-placeholder focus:border-accent-500 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                  <RiCalendarLine className="size-4 text-[#45BA50]" />
                  <span>Preferred Date (Optional)</span>
                </label>
                <input
                  type="datetime-local"
                  value={formData.requestedDate}
                  min={new Date().toISOString().slice(0, 16)}
                  onChange={(e) => setFormData({ ...formData, requestedDate: e.target.value })}
                  className="w-full rounded-2xl border border-border-button-default bg-background-secondary-default px-4 py-3.5 text-body-medium text-text-primary focus:border-accent-500 focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary flex items-center gap-1.5">
                <RiMapPinLine className="size-4 text-[#45BA50]" />
                <span>Neighborhood / General Area</span>
              </label>
              <input
                type="text"
                list="dire-dawa-job-districts"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                placeholder="e.g., Kezira / Sabian (exact location stays private until you agree)"
                className="w-full rounded-2xl border border-border-button-default bg-background-secondary-default px-4 py-3.5 text-body-medium text-text-primary placeholder:text-text-placeholder focus:border-accent-500 focus:outline-none transition-colors"
              />
              <datalist id="dire-dawa-job-districts">
                {DIRE_DAWA_DISTRICTS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-secondary">
                Work Details & Requirements
              </label>
              <textarea
                rows={4}
                required
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe the problem, access details, or tools/materials needed..."
                className="w-full rounded-2xl border border-border-button-default bg-background-secondary-default p-4 text-body-medium text-text-primary placeholder:text-text-placeholder focus:border-accent-500 focus:outline-none transition-colors leading-relaxed"
              />
            </div>

            {(error || isWorkerOffline) && (
              <div className="rounded-2xl border border-chart-5/30 bg-chart-5/10 p-4 text-caption-1-semibold text-chart-5">
                {error || t("search.offlineBookingBlocked")}
              </div>
            )}

            {success && (
              <div className="flex items-center gap-2 rounded-2xl border border-accent-500/30 bg-accent-500/10 p-4 text-caption-1-semibold text-accent-700 dark:text-accent-300">
                <RiCheckDoubleLine className="size-5 shrink-0" />
                <span>Job request sent! Waiting for the artisan to accept or decline.</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || success || isWorkerOffline}
              className="w-full rounded-full bg-accent-600 py-4 text-caption-1-semibold font-bold uppercase tracking-wider text-white shadow-xs hover:bg-accent-700 active:scale-98 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <div className="size-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  <span>Sending Request...</span>
                </>
              ) : success ? (
                <>
                  <RiCheckDoubleLine className="size-5" />
                  <span>Request Sent</span>
                </>
              ) : isWorkerOffline ? (
                <span>{t("search.currentlyOffline")}</span>
              ) : (
                <>
                  <RiSendPlane2Fill className="size-5" />
                  <span>Send Job Request</span>
                </>
              )}
            </button>
          </form>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <div className="rounded-3xl border border-border-button-default bg-background-primary-default p-6 space-y-4 shadow-xs">
            <div className="flex items-center gap-2 text-accent-600">
              <RiShieldCheckFill className="size-5" />
              <h3 className="text-caption-1-semibold font-bold uppercase tracking-wider text-text-primary">
                How Booking Works
              </h3>
            </div>
            <ol className="space-y-3 text-caption-2 text-text-secondary">
              <li className="flex gap-2.5">
                <span className="size-5 rounded-full bg-accent-600 text-white font-black flex items-center justify-center shrink-0 text-[10px]">
                  1
                </span>
                <span>
                  <strong className="text-text-primary">Send Job Request:</strong> Describe the job without revealing your exact home address yet.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="size-5 rounded-full bg-background-secondary-default border border-border-button-default text-text-primary font-black flex items-center justify-center shrink-0 text-[10px]">
                  2
                </span>
                <span>
                  <strong className="text-text-primary">Artisan Accepts &rarr; Optional Location Share:</strong> Once accepted, you can chat and optionally share a meeting/site location before signing if you want to inspect the site first.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="size-5 rounded-full bg-background-secondary-default border border-border-button-default text-text-primary font-black flex items-center justify-center shrink-0 text-[10px]">
                  3
                </span>
                <span>
                  <strong className="text-text-primary">Contract & Milestones:</strong> Finalize agreed scope, budget, and sign with your PIN when ready to start.
                </span>
              </li>
            </ol>

            {worker && (
              <Link
                href={`/client/worker/${worker.id}`}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full border border-border-button-default bg-background-secondary-default py-2.5 text-caption-1-semibold font-bold text-text-primary hover:bg-background-tertiary-default transition"
              >
                <RiChat1Line className="size-4 text-[#45BA50]" />
                <span>View Artisan Profile</span>
              </Link>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
