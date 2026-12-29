"use client";

import { useState } from "react";
import { RiSparklingLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { useLanguage } from "@/context/LanguageContext";

/**
 * AI Assistant Panel (Phase 1 & Phase 2).
 *
 * Strictly optional helper: if the endpoint is disabled, rate-limited, or
 * failing, the parent workflow continues unchanged. Output is always clearly
 * labeled by source (`ai` vs `fallback`) so deterministic fallbacks are never
 * disguised as LLM output.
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

type LangStrings = {
  titles: Record<Mode, string>;
  placeholders: Record<Mode, string>;
  buttons: Record<Mode, string>;
  working: string;
  apply: string;
  aiSource: string;
  fallbackSource: string;
  aiAnswer: string;
  fallbackAnswer: string;
  category: string;
  skills: string;
  translationMissing: string;
  failed: string;
  privacy: string;
};

const STRINGS: Record<"en" | "am" | "om", LangStrings> = {
  en: {
    titles: {
      job: "Assistant: describe it in your own words",
      support: "Assistant: ask before opening a ticket",
      profile: "Assistant: turn rough experience into a profile",
      contract: "Assistant: plain-language contract check",
      chat: "Assistant: translate a message",
      admin: "Admin copilot: case summary",
    },
    placeholders: {
      job: "e.g. My kitchen sink is leaking and the tap will not close…",
      support: "e.g. How does payment protection work?",
      profile: "e.g. I fix pipes and sinks, 6 years, worked in Dire Dawa…",
      contract: "Paste the contract scope, price and dates…",
      chat: "Paste the message to translate into your language…",
      admin: "Paste case details (no FIN or payment details)…",
    },
    buttons: {
      job: "Draft my job request",
      support: "Get an answer",
      profile: "Draft my profile",
      contract: "Summarise and check risks",
      chat: "Translate",
      admin: "Summarise case",
    },
    working: "Working…",
    apply: "Use this draft",
    aiSource: "AI draft — check it before sending",
    fallbackSource: "Basic draft (AI unavailable) — check it before sending",
    aiAnswer: "AI answer",
    fallbackAnswer: "Prepared answer (AI unavailable)",
    category: "Suggested trade",
    skills: "Suggested skills",
    translationMissing: "Translation needs an AI provider; safety check below still ran locally.",
    failed: "The assistant could not help right now. You can continue without it.",
    privacy: "Do not write your Fayda number, password, or payment details here.",
  },
  am: {
    titles: {
      job: "ረዳት፡ በራስዎ ቃላት ይግለጹ",
      support: "ረዳት፡ ቲኬት ከመክፈትዎ በፊት ይጠይቁ",
      profile: "ረዳት፡ የሥራ ልምድዎን ወደ መገለጫ ይቀይሩ",
      contract: "ረዳት፡ ቀላል የውል እና የአደጋ ማረጋገጫ",
      chat: "ረዳት፡ መልእክት ተርጉም",
      admin: "የአስተዳዳሪ ረዳት፡ የጉዳይ ማጠቃለያ",
    },
    placeholders: {
      job: "ለምሳሌ፡ የወጥ ቤቴ ማጠቢያ እየፈሰሰ ነው…",
      support: "ለምሳሌ፡ የክፍያ ጥበቃ እንዴት ይሠራል?",
      profile: "ለምሳሌ፡ ቧንቧ እና ማጠቢያ እጠግናለሁ፣ 6 ዓመት ልምድ በድሬዳዋ…",
      contract: "የውሉን ዝርዝር፣ ዋጋ እና የማጠናቀቂያ ቀን እዚህ ያስገቡ…",
      chat: "ወደ ቋንቋዎ የሚተረጎም መልእክት ያስገቡ…",
      admin: "የጉዳይ ዝርዝሮችን ያስገቡ (FIN ወይም የክፍያ ሚስጥር አያካትቱ)…",
    },
    buttons: {
      job: "የሥራ ጥያቄዬን አዘጋጅ",
      support: "መልስ አግኝ",
      profile: "መገለጫዬን አዘጋጅ",
      contract: "ውሉን አጠቃልል እና አደጋ ፈትሽ",
      chat: "ተርጉም",
      admin: "ጉዳዩን አጠቃልል",
    },
    working: "እየሠራ ነው…",
    apply: "ይህን ረቂቅ ተጠቀም",
    aiSource: "የAI ረቂቅ — ከመላክዎ በፊት ይፈትሹ",
    fallbackSource: "መሠረታዊ ረቂቅ (AI የለም) — ከመላክዎ በፊት ይፈትሹ",
    aiAnswer: "የAI መልስ",
    fallbackAnswer: "የተዘጋጀ መልስ (AI የለም)",
    category: "የተጠቆመ ሙያ",
    skills: "የተጠቆሙ ክህሎቶች",
    translationMissing: "ትርጉም የAI አቅራቢ ያስፈልገዋል፤ የደህንነት ፍተሻው በአካባቢው ሠርቷል።",
    failed: "ረዳቱ አሁን መርዳት አልቻለም። ያለ እሱ መቀጠል ይችላሉ።",
    privacy: "የፋይዳ ቁጥርዎን፣ የይለፍ ቃልዎን ወይም የክፍያ ዝርዝርዎን እዚህ አይጻፉ።",
  },
  om: {
    titles: {
      job: "Gargaaraa: jecha keetiin ibsi",
      support: "Gargaaraa: tikkeetii banuun dura gaafadhu",
      profile: "Gargaaraa: muuxannoo kee piroofaayiliitti jijjiiri",
      contract: "Gargaaraa: sakatta'insa waliigaltee afaan salphaan",
      chat: "Gargaaraa: ergaa hiiki",
      admin: "Gargaaraa bulchaa: cuunfaa dhimmaa",
    },
    placeholders: {
      job: "fkn. Sinkiin kushiinaa koo ni dhangala'a…",
      support: "fkn. Eegumsi kaffaltii akkamitti hojjeta?",
      profile: "fkn. Tuuboo fi sinkii nan supha, muuxannoo waggaa 6 Dirree Dawaatti…",
      contract: "Bal'ina waliigaltee, gatii fi guyyaa xumuraa galchi…",
      chat: "Ergaa afaan keetti hiikamu asitti galchi…",
      admin: "Bal'ina dhimmaa galchi (FIN ykn odeeffannoo kaffaltii hin galchin)…",
    },
    buttons: {
      job: "Gaaffii hojii koo qopheessi",
      support: "Deebii argadhu",
      profile: "Piroofaayilii koo qopheessi",
      contract: "Cuunfi fi balaa sakatta'i",
      chat: "Hiiki",
      admin: "Dhimma cuunfi",
    },
    working: "Hojjechaa jira…",
    apply: "Wixinee kana fayyadami",
    aiSource: "Wixinee AI — erguun dura ilaali",
    fallbackSource: "Wixinee bu'uuraa (AI hin jiru) — erguun dura ilaali",
    aiAnswer: "Deebii AI",
    fallbackAnswer: "Deebii qophaa'e (AI hin jiru)",
    category: "Ogummaa yaadame",
    skills: "Ogummaawwan yaadaman",
    translationMissing: "Hiikni tajaajila AI barbaada; sakatta'insi nageenyaa garuu asuma hojjeteera.",
    failed: "Gargaaraan amma gargaaruu hin dandeenye. Isa malee itti fufuu dandeessa.",
    privacy: "Lakkoofsa Faydaa, jecha icciitii ykn odeeffannoo kaffaltii asitti hin barreessin.",
  },
};

export default function AiAssistPanel({
  mode,
  surface = "user",
  onApplyJobDraft,
  onApplyProfileDraft,
  initialText = "",
}: {
  mode: Mode;
  surface?: "user" | "admin";
  onApplyJobDraft?: (draft: JobDraft) => void;
  onApplyProfileDraft?: (draft: { bio: string; skills: string[] }) => void;
  initialText?: string;
}) {
  const { language } = useLanguage();
  const s = STRINGS[language as keyof typeof STRINGS] ?? STRINGS.en;
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssistResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, text, language }),
      });
      const payload = (await response.json().catch(() => null)) as
        | (AssistResponse & { error?: string })
        | null;
      if (!response.ok || !payload || !payload.data) {
        setError(payload?.error || s.failed);
        return;
      }
      setResult(payload);
    } catch {
      setError(s.failed);
    } finally {
      setBusy(false);
    }
  }

  const data = result?.data ?? {};
  const list = (value: unknown): string[] =>
    Array.isArray(value) ? value.map((item) => String(item)).filter(Boolean) : [];
  const jobDraft: JobDraft | null =
    result && mode === "job"
      ? {
          title: String(data.title ?? ""),
          description: String(data.description ?? ""),
          category: String(data.category ?? "General"),
        }
      : null;
  const supportAnswer =
    result && mode === "support" ? String(data.answer ?? "") : null;

  const isAdminSurface = surface === "admin";
  const shellClass = isAdminSurface
    ? "rounded-xl border border-border bg-card p-4 sm:p-5 space-y-3"
    : "rounded-3xl border border-border-button-default bg-background-secondary-default p-5 sm:p-6 space-y-4";
  const titleClass = isAdminSurface
    ? "text-sm font-semibold text-foreground"
    : "text-headline-medium text-text-primary";
  const textareaClass = isAdminSurface
    ? "w-full rounded-lg border border-border bg-background p-3 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-ring/40 leading-relaxed"
    : "w-full rounded-xl border border-border-button-default bg-background-primary-default p-4 text-body-medium text-text-primary placeholder:text-text-placeholder outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring transition-colors leading-relaxed";
  const cardClass = isAdminSurface
    ? "rounded-lg border border-border bg-secondary/40 p-3.5 space-y-2.5"
    : "rounded-xl border border-border-button-default bg-background-primary-default p-4 space-y-3";

  return (
    <section className={shellClass}>
      <div className="flex items-center gap-2">
        <RiSparklingLine
          className={isAdminSurface ? "size-4 text-primary" : "size-5 text-foreground-icon-primary"}
          aria-hidden
        />
        <h2 className={titleClass}>{s.titles[mode]}</h2>
      </div>

      <textarea
        rows={3}
        value={text}
        maxLength={2000}
        onChange={(event) => setText(event.target.value)}
        placeholder={s.placeholders[mode]}
        className={textareaClass}
      />
      <p className={isAdminSurface ? "text-[11px] text-muted-foreground" : "text-caption-1-semibold text-text-tertiary"}>
        {s.privacy}
      </p>

      <Button
        type="button"
        variant="secondary"
        disabled={busy || text.trim().length < 3}
        onClick={run}
      >
        {busy ? s.working : s.buttons[mode]}
      </Button>

      {error ? (
        <p className={isAdminSurface ? "text-xs font-medium text-destructive" : "text-caption-1-semibold text-text-error-primary"} role="alert">
          {error}
        </p>
      ) : null}

      {result && jobDraft ? (
        <div className={cardClass}>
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
        <div className={cardClass}>
          <p className="text-caption-1-semibold text-text-tertiary">
            {result.source === "ai" ? s.aiSource : s.fallbackSource}
          </p>
          <p className="text-body-medium text-text-secondary">{String(data.bio ?? "")}</p>
          <p className="text-caption-1-semibold text-text-secondary">
            {s.skills}: {list(data.skills).join(", ")}
          </p>
          {onApplyProfileDraft ? (
            <Button
              type="button"
              onClick={() =>
                onApplyProfileDraft({
                  bio: String(data.bio ?? ""),
                  skills: list(data.skills),
                })
              }
            >
              {s.apply}
            </Button>
          ) : null}
        </div>
      ) : null}

      {result && (mode === "contract" || mode === "admin") ? (
        <div className={cardClass}>
          <p className={isAdminSurface ? "text-[11px] font-medium text-muted-foreground" : "text-caption-1-semibold text-text-tertiary"}>
            {result.source === "ai" ? s.aiAnswer : s.fallbackAnswer}
          </p>
          <p className={isAdminSurface ? "text-xs text-foreground" : "text-body-medium text-text-secondary"}>
            {String(data.summary ?? "")}
          </p>
          <ul className="list-disc ps-5 space-y-1">
            {list(mode === "contract" ? data.risks : data.checklist).map((item) => (
              <li
                key={item}
                className={isAdminSurface ? "text-xs text-muted-foreground" : "text-body-medium text-text-secondary"}
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result && mode === "chat" ? (
        <div className={cardClass}>
          <p className="text-caption-1-semibold text-text-tertiary">
            {result.source === "ai" ? s.aiAnswer : s.fallbackAnswer}
          </p>
          <p className="text-body-medium text-text-secondary">
            {data.translation ? String(data.translation) : s.translationMissing}
          </p>
          {list((data.flags as Array<{ message?: string }> | undefined)?.map((f) => f.message ?? "")).map((item) => (
            <p key={item} className="text-caption-1-semibold text-text-error-primary" role="alert">
              {item}
            </p>
          ))}
        </div>
      ) : null}

      {result && supportAnswer ? (
        <div className={cardClass}>
          <p className="text-caption-1-semibold text-text-tertiary">
            {result.source === "ai" ? s.aiAnswer : s.fallbackAnswer}
          </p>
          <p className="text-body-medium text-text-secondary">{supportAnswer}</p>
        </div>
      ) : null}
    </section>
  );
}
