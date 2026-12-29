"use client";

import { useState } from "react";
import { RiSparklingLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { useLanguage } from "@/context/LanguageContext";

/**
 * AI Phase 1 assistant panel (job drafting / support answers).
 *
 * The panel is an optional helper: if the assistant endpoint is switched
 * off, rate-limited or failing, the surrounding form keeps working exactly
 * as before. Answers are labelled by source so a local fallback answer is
 * never presented as AI output.
 */

type Mode = "job" | "support";

interface JobDraft {
  title: string;
  description: string;
  category: string;
}

interface AssistResponse {
  source: "ai" | "fallback";
  degraded: boolean;
  data: JobDraft | { answer: string };
}

const STRINGS = {
  en: {
    jobTitle: "Assistant: describe it in your own words",
    supportTitle: "Assistant: ask before opening a ticket",
    jobPlaceholder: "e.g. My kitchen sink is leaking and the tap will not close…",
    supportPlaceholder: "e.g. How does payment protection work?",
    jobButton: "Draft my job request",
    supportButton: "Get an answer",
    working: "Working…",
    apply: "Use this draft",
    aiSource: "AI draft — check it before sending",
    fallbackSource: "Basic draft (AI unavailable) — check it before sending",
    aiAnswer: "AI answer",
    fallbackAnswer: "Prepared answer (AI unavailable)",
    category: "Suggested trade",
    failed: "The assistant could not help right now. You can continue without it.",
    privacy:
      "Do not write your Fayda number, password or payment details here.",
  },
  am: {
    jobTitle: "ረዳት፡ በራስዎ ቃላት ይግለጹ",
    supportTitle: "ረዳት፡ ቲኬት ከመክፈትዎ በፊት ይጠይቁ",
    jobPlaceholder: "ለምሳሌ፡ የወጥ ቤቴ ማጠቢያ እየፈሰሰ ነው…",
    supportPlaceholder: "ለምሳሌ፡ የክፍያ ጥበቃ እንዴት ይሠራል?",
    jobButton: "የሥራ ጥያቄዬን አዘጋጅ",
    supportButton: "መልስ አግኝ",
    working: "እየሠራ ነው…",
    apply: "ይህን ረቂቅ ተጠቀም",
    aiSource: "የAI ረቂቅ — ከመላክዎ በፊት ይፈትሹ",
    fallbackSource: "መሠረታዊ ረቂቅ (AI የለም) — ከመላክዎ በፊት ይፈትሹ",
    aiAnswer: "የAI መልስ",
    fallbackAnswer: "የተዘጋጀ መልስ (AI የለም)",
    category: "የተጠቆመ ሙያ",
    failed: "ረዳቱ አሁን መርዳት አልቻለም። ያለ እሱ መቀጠል ይችላሉ።",
    privacy: "የፋይዳ ቁጥርዎን፣ የይለፍ ቃልዎን ወይም የክፍያ ዝርዝርዎን እዚህ አይጻፉ።",
  },
  om: {
    jobTitle: "Gargaaraa: jecha keetiin ibsi",
    supportTitle: "Gargaaraa: tikkeetii banuun dura gaafadhu",
    jobPlaceholder: "fkn. Sinkiin kushiinaa koo ni dhangala'a…",
    supportPlaceholder: "fkn. Eegumsi kaffaltii akkamitti hojjeta?",
    jobButton: "Gaaffii hojii koo qopheessi",
    supportButton: "Deebii argadhu",
    working: "Hojjechaa jira…",
    apply: "Wixinee kana fayyadami",
    aiSource: "Wixinee AI — erguun dura ilaali",
    fallbackSource: "Wixinee bu'uuraa (AI hin jiru) — erguun dura ilaali",
    aiAnswer: "Deebii AI",
    fallbackAnswer: "Deebii qophaa'e (AI hin jiru)",
    category: "Ogummaa yaadame",
    failed: "Gargaaraan amma gargaaruu hin dandeenye. Isa malee itti fufuu dandeessa.",
    privacy: "Lakkoofsa Faydaa, jecha icciitii ykn odeeffannoo kaffaltii asitti hin barreessin.",
  },
} as const;

export default function AiAssistPanel({
  mode,
  onApplyJobDraft,
}: {
  mode: Mode;
  onApplyJobDraft?: (draft: JobDraft) => void;
}) {
  const { language } = useLanguage();
  const s = STRINGS[language] ?? STRINGS.en;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssistResponse | null>(null);

  async function run() {
    if (text.trim().length < 3 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, text, language }),
      });
      const payload = (await response.json().catch(() => null)) as
        | AssistResponse
        | { error?: string }
        | null;
      if (!response.ok || !payload || !("data" in payload)) {
        throw new Error("assist failed");
      }
      setResult(payload);
    } catch {
      setResult(null);
      setError(s.failed);
    } finally {
      setBusy(false);
    }
  }

  const jobDraft =
    mode === "job" && result ? (result.data as JobDraft) : null;
  const supportAnswer =
    mode === "support" && result
      ? (result.data as { answer: string }).answer
      : null;

  return (
    <section className="rounded-3xl border border-border-button-default bg-background-secondary-default p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <RiSparklingLine className="size-5 text-foreground-icon-primary" aria-hidden />
        <h2 className="text-headline-medium text-text-primary">
          {mode === "job" ? s.jobTitle : s.supportTitle}
        </h2>
      </div>

      <textarea
        rows={3}
        value={text}
        maxLength={2000}
        onChange={(event) => setText(event.target.value)}
        placeholder={mode === "job" ? s.jobPlaceholder : s.supportPlaceholder}
        className="w-full rounded-xl border border-border-button-default bg-background-primary-default p-4 text-body-medium text-text-primary placeholder:text-text-placeholder outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring transition-colors leading-relaxed"
      />
      <p className="text-caption-1-semibold text-text-tertiary">{s.privacy}</p>

      <Button
        type="button"
        variant="secondary"
        disabled={busy || text.trim().length < 3}
        onClick={run}
      >
        {busy ? s.working : mode === "job" ? s.jobButton : s.supportButton}
      </Button>

      {error ? (
        <p className="text-caption-1-semibold text-text-error-primary" role="alert">
          {error}
        </p>
      ) : null}

      {result && jobDraft ? (
        <div className="rounded-xl border border-border-button-default bg-background-primary-default p-4 space-y-3">
          <p className="text-caption-1-semibold text-text-tertiary">
            {result.source === "ai" ? s.aiSource : s.fallbackSource}
          </p>
          <p className="text-headline-medium text-text-primary">{jobDraft.title}</p>
          <p className="text-body-medium text-text-secondary">{jobDraft.description}</p>
          <p className="text-caption-1-semibold text-text-secondary">
            {s.category}: {jobDraft.category}
          </p>
          {onApplyJobDraft ? (
            <Button type="button" onClick={() => onApplyJobDraft(jobDraft)}>
              {s.apply}
            </Button>
          ) : null}
        </div>
      ) : null}

      {result && supportAnswer ? (
        <div className="rounded-xl border border-border-button-default bg-background-primary-default p-4 space-y-2">
          <p className="text-caption-1-semibold text-text-tertiary">
            {result.source === "ai" ? s.aiAnswer : s.fallbackAnswer}
          </p>
          <p className="text-body-medium text-text-secondary">{supportAnswer}</p>
        </div>
      ) : null}
    </section>
  );
}
