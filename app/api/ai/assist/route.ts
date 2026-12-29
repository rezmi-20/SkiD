import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  aiAssistEnabled,
  assistAdminSummary,
  assistChat,
  assistContractSummary,
  assistJobDraft,
  assistProfileDraft,
  assistSupportAnswer,
  type AiLanguage,
} from "@/lib/ai-assist";
import { getAdminSessionFromCookies } from "@/lib/admin-session";

/**
 * AI Phase 1 assistant endpoint.
 *
 * Authenticated and rate-limited because a configured provider costs money
 * per request. Always returns a usable answer: when the provider is not
 * configured, disabled, or failing, the deterministic local fallback answers
 * and `source: "fallback"` tells the UI to label it honestly.
 */

const MAX_TEXT_CHARS = 2_000;
const MODES = ["job", "support", "profile", "contract", "chat", "admin"] as const;
const RATE_LIMIT_PER_HOUR = 20;
const requestLog = new Map<string, number[]>();

function isRateLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (requestLog.get(userId) ?? []).filter(
    (timestamp) => now - timestamp < 60 * 60 * 1000,
  );
  recent.push(now);
  requestLog.set(userId, recent);
  return recent.length > RATE_LIMIT_PER_HOUR;
}

function parseLanguage(value: unknown): AiLanguage {
  return value === "am" || value === "om" ? value : "en";
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!aiAssistEnabled()) {
      return NextResponse.json(
        { error: "The assistant is currently switched off." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (isRateLimited(session.user.id)) {
      return NextResponse.json(
        { error: "Too many assistant requests. Please try again later." },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }

    const body: unknown = await req.json().catch(() => null);
    const mode = (body as { mode?: unknown } | null)?.mode;
    const text = (body as { text?: unknown } | null)?.text;
    if (typeof mode !== "string" || !(MODES as readonly string[]).includes(mode)) {
      return NextResponse.json({ error: "Invalid assistant mode." }, { status: 400 });
    }
    if (typeof text !== "string" || text.trim().length < 3) {
      return NextResponse.json(
        { error: "Please write a little more so the assistant can help." },
        { status: 400 },
      );
    }
    if (text.length > MAX_TEXT_CHARS) {
      return NextResponse.json(
        { error: `Please keep the text under ${MAX_TEXT_CHARS} characters.` },
        { status: 413 },
      );
    }

    const language = parseLanguage((body as { language?: unknown }).language);

    // Admin copilot summarises case material: admin session required,
    // a normal signed-in user must not reach it.
    if (mode === "admin" && !(await getAdminSessionFromCookies())) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const result =
      mode === "job" ? await assistJobDraft(text, language)
      : mode === "support" ? await assistSupportAnswer(text, language)
      : mode === "profile" ? await assistProfileDraft(text, language)
      : mode === "contract" ? await assistContractSummary(text, language)
      : mode === "chat" ? await assistChat(text, language)
      : await assistAdminSummary(text, language);

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error(
      "[AI_ASSIST_FATAL]",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { error: "The assistant could not help right now. You can continue without it." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
