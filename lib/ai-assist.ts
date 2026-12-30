import {
  CircuitBreaker,
  ProviderUnavailableError,
  redactSensitiveText,
  withTimeout,
} from "./provider-resilience.ts";
import { detectChatSafety, type ChatSafetyFlag } from "./chat-safety.ts";

/**
 * AI Phase 1 & 2: assistive features only (job drafting, support FAQ,
 * worker profile polishing, contract risk summary, chat translation/safety,
 * and admin dispute checklist).
 *
 * Design rules:
 *  - AI is optional and never in the critical path. Verification, payment
 *    release, and dispute decisions remain strictly human-owned.
 *  - Provider-agnostic (OpenAI-compatible REST endpoint via AI_PROVIDER_* env
 *    vars). Without a key or with AI_ASSIST_ENABLED=false, deterministic local
 *    fallbacks answer so forms never fail.
 *  - Sensitive text (FINs, phone numbers, emails, account numbers) is redacted
 *    before external requests while preserving ISO completion dates.
 */

export type AiLanguage = "en" | "am" | "om";
export type AiAssistMode = "job" | "support" | "profile" | "contract" | "chat" | "admin";

export interface JobDraft {
  title: string;
  description: string;
  category: string;
}

export interface ProfileDraft {
  bio: string;
  skills: string[];
}

export interface ContractSummary {
  summary: string;
  risks: string[];
}

export interface ChatAssist {
  translation: string | null;
  flags: ChatSafetyFlag[];
}

export interface AdminSummary {
  summary: string;
  checklist: string[];
}

export interface AiAssistResult<T> {
  source: "ai" | "fallback";
  /** True when an external AI provider was wanted/configured but unavailable. */
  degraded: boolean;
  data: T;
}

const PROVIDER_NAME = "AI provider";
const PROVIDER_TIMEOUT_MS = 12_000;
const MAX_INPUT_CHARS = 2_000;

const breaker = new CircuitBreaker(PROVIDER_NAME, {
  failureThreshold: 3,
  cooldownMs: 60_000,
});

export function aiAssistEnabled(): boolean {
  return process.env.AI_ASSIST_ENABLED !== "false";
}

export function aiProviderConfigured(): boolean {
  return Boolean(
    process.env.AI_PROVIDER_API_KEY?.trim() && process.env.AI_MODEL?.trim(),
  );
}

export function aiCircuitState(): "closed" | "open" | "half-open" {
  return breaker.state;
}

interface TradeRule {
  category: string;
  title: string;
  keywords: string[];
}

const TRADE_RULES: TradeRule[] = [
  {
    category: "Plumber",
    title: "Plumbing repair needed",
    keywords: [
      "leak", "pipe", "sink", "tap", "toilet", "drain", "water",
      "ቧንቧ", "ውሃ", "ፍሳሽ", "tuuboo", "bishaan", "lixuu",
    ],
  },
  {
    category: "Electrician",
    title: "Electrical repair needed",
    keywords: [
      "electric", "power", "light", "socket", "wire", "breaker", "generator",
      "መብራት", "ኤሌክትሪክ", "ibsaa", "elektiriikii",
    ],
  },
  {
    category: "Painter",
    title: "Painting work needed",
    keywords: ["paint", "wall colour", "wall color", "ቀለም", "halluu", "dibuu"],
  },
  {
    category: "Carpenter",
    title: "Carpentry work needed",
    keywords: [
      "wood", "door", "cabinet", "furniture", "wardrobe",
      "እንጨት", "በር", "mukaa", "balbala",
    ],
  },
  {
    category: "House Finishing",
    title: "House finishing work needed",
    keywords: [
      "tile", "plaster", "roof", "floor", "ceiling", "renovat",
      "ጣራ", "ወለል", "baaxii", "lafa",
    ],
  },
];

export function detectTrade(text: string): TradeRule {
  const lower = text.toLowerCase();
  for (const rule of TRADE_RULES) {
    if (rule.keywords.some((keyword) => lower.includes(keyword))) return rule;
  }
  return { category: "General", title: "Skilled worker needed", keywords: [] };
}

export function fallbackJobDraft(text: string): JobDraft {
  const clean = redactSensitiveText(text).trim().replace(/\s+/g, " ");
  const rule = detectTrade(clean);
  const firstSentence = clean.split(/[.!?።]/)[0]?.trim() || clean;
  const title =
    firstSentence.length >= 10 && firstSentence.length <= 70
      ? firstSentence.charAt(0).toUpperCase() + firstSentence.slice(1)
      : rule.title;
  return {
    title,
    description:
      clean.length >= 30
        ? clean
        : `${clean}. Please inspect the work, confirm the materials and tools needed, and agree the price and time before starting.`,
    category: rule.category,
  };
}

interface SupportTopic {
  keywords: string[];
  answer: string;
}

const SUPPORT_TOPICS: SupportTopic[] = [
  {
    keywords: ["pay", "payment", "chapa", "money", "refund", "receipt", "subaccount", "payout", "bank", "telebirr", "ክፍያ", "kaffaltii"],
    answer:
      "Payments are made through Chapa inside DireSkill. Your money is held until you confirm the work is complete, then it is released to the worker. Workers must first connect a Chapa payout account (Telebirr or Ethiopian bank) under Profile Settings → Payout Setup. After payment, both client and worker can download the Chapa receipt from Contracts or Payments — or submit a manual receipt verification with transaction ID and screenshot if a Chapa callback was delayed. Never pay outside the app.",
  },
  {
    keywords: ["verify", "verification", "fayda", "fin", "certificate", "rating", "identity", "ማረጋገጫ", "mirkaneessuu"],
    answer:
      "Identity verification uses your 12-digit Fayda FIN and a clear Fayda ID document (photo or PDF). Your FIN is encrypted and only the last 4 digits are visible. Workers may upload optional training certificates during registration (workers with certificates start with a 5.0 baseline rating; without certificates, 3.5). An administrator reviews verification; if resubmission is requested, you can upload updated documents from Profile Settings.",
  },
  {
    keywords: ["dispute", "problem", "complain", "appeal", "evidence", "worker did not", "ክርክር", "wal-dhabdee"],
    answer:
      "If work goes wrong, open a dispute from the contract page before confirming completion. While a dispute is open, held payment cannot be released. Upload photos, videos, or messages as evidence; a Dispute & Payment Admin will review both sides, communicate in the dispute thread, and issue a binding ruling (or you can file an appeal if needed).",
  },
  {
    keywords: ["contract", "agree", "sign", "pin", "hash", "pdf", "terms", "ውል", "waliigaltee"],
    answer:
      "A contract starts after a worker accepts your job request. Review or propose counter-terms, share your meeting location if needed, set up your 4-digit Contract PIN, and sign digitally. Once both client and worker sign, DireSkill locks the contract with a SHA-256 integrity hash and generates a downloadable PDF.",
  },
  {
    keywords: ["job", "book", "invite", "online", "offline", "availability", "location", "map", "message", "chat", "photo", "video"],
    answer:
      "Clients search available Workers by trade and Dire Dawa district, view their profile, and send a formal job invitation first. Workers can toggle Online/Offline availability from their dashboard, accept or decline invitations, share meeting locations, and exchange text, photos, or videos inside Messages.",
  },
  {
    keywords: ["profile", "edit", "update", "settings", "avatar", "photo", "language", "amharic", "oromo", "delete"],
    answer:
      "Open Profile to view your identity, verification status, stats, and details, and choose Update Profile & Settings to edit allowed fields (bio, skills, district, hourly rate, language, Contract PIN, or password). Verified legal names and FINs are locked after Fayda approval, and worker profile photo changes require admin review.",
  },
  {
    keywords: ["password", "login", "sign in", "register", "google", "otp", "account", "መግቢያ", "seensaa"],
    answer:
      "Sign in with email or Ethiopian phone (+251/09...) and password, or use Continue with Google. New accounts verify their email via a 6-digit OTP code (or complete profile type selection after Google sign-in). Use Forgot Password on the login page if you cannot sign in, and never share your password or OTP code.",
  },
];

export function fallbackSupportAnswer(question: string): string {
  const lower = question.toLowerCase();
  for (const topic of SUPPORT_TOPICS) {
    if (topic.keywords.some((keyword) => lower.includes(keyword))) {
      return topic.answer;
    }
  }
  return "I could not find a prepared answer for that. Please open a support ticket below and the support team will help you. For payment, verification, contract or dispute questions, include the related job or contract so the team can find your record quickly.";
}

const SKILL_KEYWORDS: Array<[string, string[]]> = [
  ["Plumbing", ["plumb", "pipe", "sink", "drain", "toilet", "water", "ቧንቧ", "tuuboo"]],
  ["Electrical work", ["electric", "wiring", "socket", "breaker", "light", "ኤሌክትሪክ", "ibsaa"]],
  ["Painting", ["paint", "wall", "plaster", "ቀለም", "halluu"]],
  ["Carpentry", ["wood", "door", "cabinet", "furniture", "እንጨት", "mukaa"]],
  ["Tiling & Finishing", ["tile", "floor", "ceiling", "roof", "renovat", "ጣራ", "baaxii"]],
  ["Satellite & Solar", ["dish", "satellite", "solar", "inverter", "ዲሽ"]],
];

export function fallbackProfileDraft(text: string): ProfileDraft {
  const clean = redactSensitiveText(text).trim().replace(/\s+/g, " ");
  const lower = clean.toLowerCase();
  const skills = SKILL_KEYWORDS
    .filter(([, words]) => words.some((word) => lower.includes(word)))
    .map(([skill]) => skill);
  const years = clean.match(/(\d{1,2})\s*(years?|ዓመት|waggaa)/i)?.[1];
  const trade = detectTrade(clean).category;
  const bio = [
    trade !== "General" ? `${trade} based in Dire Dawa.` : "Skilled worker based in Dire Dawa.",
    years ? `${years} years of experience.` : null,
    clean.length >= 20 ? clean.charAt(0).toUpperCase() + clean.slice(1) : null,
    "Available for jobs through SkiD — agree scope, price and time in the contract before work starts.",
  ].filter(Boolean).join(" ");
  return { bio, skills: skills.length ? skills : [trade] };
}

export function fallbackContractSummary(text: string): ContractSummary {
  const clean = redactSensitiveText(text).trim().replace(/\s+/g, " ");
  const lower = clean.toLowerCase();
  const risks: string[] = [];
  if (!/(etb|birr|price|amount|ክፍያ|kaffaltii|\d{3,})/i.test(clean)) {
    risks.push("No price or amount is stated — agree the total before signing.");
  }
  if (!/(date|deadline|finish|complete by|ቀን|guyyaa|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2})/i.test(clean)) {
    risks.push("No completion date is stated — agree when the work must finish.");
  }
  if (!/(material|tools|equipment|ቁሳቁስ|meeshaa)/i.test(clean)) {
    risks.push("Materials and tools are not mentioned — agree who provides them.");
  }
  if (/(pay|payment).{0,30}(outside|directly|telebirr|cash|before)/i.test(clean)) {
    risks.push("Payment outside SkiD or fully in advance removes payment protection.");
  }
  if (lower.length < 80) {
    risks.push("The scope is very short — describe exactly what is included and excluded.");
  }
  const first = clean.split(/[.!?።]/).filter(Boolean).slice(0, 2).join(". ");
  return {
    summary: first ? `${first}.` : clean,
    risks: risks.length
      ? risks
      : ["No obvious gaps found by the basic check — still read the full contract before signing."],
  };
}

export function fallbackChatAssist(text: string, language: AiLanguage = "en"): ChatAssist {
  return { translation: null, flags: detectChatSafety(text, language) };
}

export function fallbackAdminSummary(text: string): AdminSummary {
  const clean = redactSensitiveText(text).trim().replace(/\s+/g, " ");
  const sentences = clean.split(/[.!?።]/).filter(Boolean);
  return {
    summary: sentences.slice(0, 3).join(". ") + (sentences.length ? "." : ""),
    checklist: [
      "Read both sides' evidence before deciding.",
      "Check contract scope, price and payment state.",
      "Confirm held payment stays frozen while the dispute is open.",
      "Record the decision and reason in the case notes.",
    ],
  };
}

function providerBaseUrl(): string {
  const raw = process.env.AI_PROVIDER_BASE_URL?.trim() || "https://api.openai.com/v1";
  const url = new URL(raw);
  if (url.protocol !== "https:") {
    throw new ProviderUnavailableError(PROVIDER_NAME, "AI provider URL must use HTTPS.");
  }
  return raw.replace(/\/+$/, "");
}

async function callProvider(systemPrompt: string, userText: string): Promise<string> {
  const apiKey = process.env.AI_PROVIDER_API_KEY?.trim();
  const model = process.env.AI_MODEL?.trim();
  if (!apiKey || !model) {
    throw new ProviderUnavailableError(PROVIDER_NAME, "AI provider is not configured.");
  }

  return breaker.run(() =>
    withTimeout(
      PROVIDER_NAME,
      (async () => {
        const response = await fetch(`${providerBaseUrl()}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.3,
            max_tokens: 500,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: redactSensitiveText(userText) },
            ],
          }),
          signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
        });
        if (!response.ok) {
          throw new ProviderUnavailableError(
            PROVIDER_NAME,
            `AI provider returned HTTP ${response.status}.`,
          );
        }
        const payload: unknown = await response.json();
        const content = (
          payload as {
            choices?: Array<{ message?: { content?: unknown } }>;
          }
        )?.choices?.[0]?.message?.content;
        if (typeof content !== "string" || !content.trim()) {
          throw new ProviderUnavailableError(PROVIDER_NAME, "AI provider returned no text.");
        }
        return content.trim();
      })(),
      PROVIDER_TIMEOUT_MS,
    ),
  );
}

const LANGUAGE_NAMES: Record<AiLanguage, string> = {
  en: "English",
  am: "Amharic",
  om: "Afaan Oromoo",
};

function parseJobDraft(raw: string, originalText: string): JobDraft {
  const fallback = fallbackJobDraft(originalText);
  try {
    const jsonText = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
    const parsed = JSON.parse(jsonText) as Partial<JobDraft>;
    return {
      title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : fallback.title,
      description:
        typeof parsed.description === "string" && parsed.description.trim()
          ? parsed.description.trim()
          : fallback.description,
      category:
        typeof parsed.category === "string" && parsed.category.trim()
          ? parsed.category.trim()
          : fallback.category,
    };
  } catch {
    return fallback;
  }
}

function parseJson<T>(raw: string, fallbackValue: T): T {
  try {
    return { ...fallbackValue, ...(JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as object) } as T;
  } catch {
    return fallbackValue;
  }
}

async function runAssist<T>(
  input: string,
  fallback: (text: string) => T,
  prompt: string,
  parse: (raw: string, text: string) => T,
): Promise<AiAssistResult<T>> {
  const text = input.trim().slice(0, MAX_INPUT_CHARS);
  if (!aiAssistEnabled() || !aiProviderConfigured()) {
    return { source: "fallback", degraded: false, data: fallback(text) };
  }
  try {
    const raw = await callProvider(prompt, text);
    return { source: "ai", degraded: false, data: parse(raw, text) };
  } catch {
    return { source: "fallback", degraded: true, data: fallback(text) };
  }
}

export async function assistJobDraft(
  text: string,
  language: AiLanguage,
): Promise<AiAssistResult<JobDraft>> {
  return runAssist(
    text,
    fallbackJobDraft,
    [
      "You help clients in Dire Dawa, Ethiopia write clear job requests for skilled workers.",
      `Reply in ${LANGUAGE_NAMES[language]} with ONLY a JSON object: {"title": string, "description": string, "category": string}.`,
      "Category must be one of: Electrician, Plumber, Painter, Carpenter, House Finishing, General.",
      "Never invent prices, ratings, availability or personal details. Keep the description factual and under 120 words.",
    ].join(" "),
    parseJobDraft,
  );
}

export async function assistSupportAnswer(
  question: string,
  language: AiLanguage,
): Promise<AiAssistResult<{ answer: string }>> {
  return runAssist(
    question,
    (q) => ({ answer: fallbackSupportAnswer(q) }),
    [
      "You are the SkiD support assistant for a skills marketplace in Dire Dawa, Ethiopia.",
      `Answer in ${LANGUAGE_NAMES[language]}, briefly and helpfully, using only these facts:`,
      SUPPORT_TOPICS.map((topic) => `- ${topic.answer}`).join("\n"),
      "Never approve verification, release payment or decide disputes; direct those to administrators.",
      "If the facts do not cover the question, say so and suggest opening a support ticket.",
    ].join(" "),
    (raw) => ({ answer: raw }),
  );
}

export function assistProfileDraft(text: string, language: AiLanguage) {
  return runAssist(
    text,
    fallbackProfileDraft,
    `Rewrite a worker's rough experience into a professional profile. Reply in ${LANGUAGE_NAMES[language]} with ONLY JSON {"bio": string, "skills": string[]}. Never invent years, certificates, ratings or prices not stated.`,
    (raw, t) => parseJson(raw, fallbackProfileDraft(t)),
  );
}

export function assistContractSummary(text: string, language: AiLanguage) {
  return runAssist(
    text,
    fallbackContractSummary,
    `Summarise this contract in plain ${LANGUAGE_NAMES[language]} for a non-lawyer. Reply with ONLY JSON {"summary": string, "risks": string[]}. Flag missing price, date, materials, or off-platform/advance payment. This is not legal advice.`,
    (raw, t) => parseJson(raw, fallbackContractSummary(t)),
  );
}

export function assistChat(text: string, language: AiLanguage) {
  return runAssist(
    text,
    (t) => fallbackChatAssist(t, language),
    `Translate this marketplace chat message into ${LANGUAGE_NAMES[language]}. Reply with ONLY the translation, no explanation.`,
    (raw, t) => ({ translation: raw, flags: detectChatSafety(t, language) }),
  );
}

export function assistAdminSummary(text: string, language: AiLanguage) {
  return runAssist(
    text,
    fallbackAdminSummary,
    `Summarise this dispute case for an administrator in ${LANGUAGE_NAMES[language]}. Reply with ONLY JSON {"summary": string, "checklist": string[]}. Never recommend who should win; the administrator decides.`,
    (raw, t) => parseJson(raw, fallbackAdminSummary(t)),
  );
}
