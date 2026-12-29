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

type Mode = "job" | "support" | "profile" | "contract" | "chat" | "admin";

interface JobDraft {
  title: string;
  description: string;
  category: string;
}

interface AssistResponse {
  source: "ai" | "fallback";
  degraded: boolean;
  data: Record<string, unknown>;
}

const MODE_COPY: Record<Mode, { title: string; placeholder: string; button: string }> = {
  job: { title: "Assistant: describe it in your own words", placeholder: "e.g. My kitchen sink is leaking…", button: "Draft my job request" },
  support: { title: "Assistant: ask before opening a ticket", placeholder: "e.g. How does payment protection work?", button: "Get an answer" },
  profile: { title: "Assistant: turn rough experience into a profile", placeholder: "e.g. I fix pipes and sinks, 6 years, worked in Dire Dawa…", button: "Draft my profile" },
  contract: { title: "Assistant: plain-language contract check", placeholder: "Paste the contract scope, price and dates…", button: "Summarise and check risks" },
  chat: { title: "Assistant: translate a message", placeholder: "Paste the message to translate into your language…", button: "Translate" },
  admin: { title: "Admin copilot: case summary", placeholder: "Paste case details (no FIN or payment details)…", button: "Summarise case" },
};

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
  onApplyProfileDraft,
  initialText = "",
}: {
  mode: Mode;
  onApplyJobDraft?: (draft: JobDraft) => void;
  onApplyProfileDraft?: (draft: { bio: string; skills: string[] }) => void;
  initialText?: string;
}) {
  const { language } = useLanguage();
  const s = STRINGS[language] ?? STRINGS.en;
  const [text, setText] = useState(initialText);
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

  const data = (result?.data ?? {}) as Record<string, unknown>;
  const jobDraft = mode === "job" && result ? (data as unknown as JobDraft) : null;
  const supportAnswer = mode === "support" && result ? String(data.answer ?? "") : null;
  const list = (value: unknown): string[] =>
    Array.isArray(value) ? value.map(String) : [];

  return (
    <section className="rounded-3xl border border-border-button-default bg-background-secondary-default p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <RiSparklingLine className="size-5 text-foreground-icon-primary" aria-hidden />
        <h2 className="text-headline-medium text-text-primary">
          {mode === "job" ? s.jobTitle : mode === "support" ? s.supportTitle : MODE_COPY[mode].title}
        </h2>
      </div>

      <textarea
        rows={3}
        value={text}
        maxLength={2000}
        onChange={(event) => setText(event.target.value)}
        placeholder={mode === "job" ? s.jobPlaceholder : mode === "support" ? s.supportPlaceholder : MODE_COPY[mode].placeholder}
        className="w-full rounded-xl border border-border-button-default bg-background-primary-default p-4 text-body-medium text-text-primary placeholder:text-text-placeholder outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring transition-colors leading-relaxed"
      />
      <p className="text-caption-1-semibold text-text-tertiary">{s.privacy}</p>

      <Button
        type="button"
        variant="secondary"
        disabled={busy || text.trim().length < 3}
        onClick={run}
      >
        {busy ? s.working : mode === "job" ? s.jobButton : mode === "support" ? s.supportButton : MODE_COPY[mode].button}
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

      {result && mode === "profile" ? (
        <div className="rounded-xl border border-border-button-default bg-background-primary-default p-4 space-y-3">
          <p className="text-caption-1-semibold text-text-tertiary">{result.source === "ai" ? s.aiSource : s.fallbackSource}</p>
          <p className="text-body-medium text-text-secondary">{String(data.bio ?? "")}</p>
          <p className="text-caption-1-semibold text-text-secondary">Skills: {list(data.skills).join(", ")}</p>
          {onApplyProfileDraft ? (
            <Button type="button" onClick={() => onApplyProfileDraft({ bio: String(data.bio ?? ""), skills: list(data.skills) })}>{s.apply}</Button>
          ) : null}
        </div>
      ) : null}

      {result && (mode === "contract" || mode === "admin") ? (
        <div className="rounded-xl border border-border-button-default bg-background-primary-default p-4 space-y-3">
          <p className="text-caption-1-semibold text-text-tertiary">{result.source === "ai" ? s.aiAnswer : s.fallbackAnswer}</p>
          <p className="text-body-medium text-text-secondary">{String(data.summary ?? "")}</p>
          <ul className="list-disc ps-5 space-y-1">
            {list(mode === "contract" ? data.risks : data.checklist).map((item) => (
              <li key={item} className="text-body-medium text-text-secondary">{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {result && mode === "chat" ? (
        <div className="rounded-xl border border-border-button-default bg-background-primary-default p-4 space-y-2">
          <p className="text-caption-1-semibold text-text-tertiary">{result.source === "ai" ? s.aiAnswer : s.fallbackAnswer}</p>
          <p className="text-body-medium text-text-secondary">
            {data.translation ? String(data.translation) : "Translation needs the AI provider; safety check below still ran locally."}
          </p>
          {list((data.flags as Array<{ message?: string }> | undefined)?.map((f) => f.message ?? "")).map((item) => (
            <p key={item} className="text-caption-1-semibold text-text-error-primary" role="alert">{item}</p>
          ))}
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
