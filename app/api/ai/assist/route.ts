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
import { getAdminPrincipal, hasAdminPermission } from "@/lib/admin-authorization";

/**
 * AI Assistant endpoint (Phase 1 + Phase 2).
 *
 * - Authenticated and rate-limited (20 requests / hour / actor).
 * - Public user modes (`job`, `support`, `profile`, `contract`, `chat`) require a
 *   signed-in user session (`auth()`), with `profile` restricted to workers.
 * - `admin` mode authorizes an active administrator via `getAdminPrincipal()`
 *   with `disputes.read` permission (no client/worker Neon Auth session needed).
 * - Always degrades safely to deterministic local fallbacks if no AI provider
 *   key is set or the provider fails.
 */

const MAX_TEXT_CHARS = 2_000;
const MODES = ["job", "support", "profile", "contract", "chat", "admin"] as const;
const RATE_LIMIT_PER_HOUR = 20;
const requestLog = new Map<string, number[]>();

function isRateLimited(actorKey: string): boolean {
  const now = Date.now();
  const recent = (requestLog.get(actorKey) ?? []).filter(
    (timestamp) => now - timestamp < 60 * 60 * 1000,
  );
  recent.push(now);
  requestLog.set(actorKey, recent);
  return recent.length > RATE_LIMIT_PER_HOUR;
}

function parseLanguage(value: unknown): AiLanguage {
  return value === "am" || value === "om" ? value : "en";
}

export async function POST(req: NextRequest) {
  try {
    if (!aiAssistEnabled()) {
      return NextResponse.json(
        { error: "The assistant is currently switched off." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    const body: unknown = await req.json().catch(() => null);
    const mode = (body as { mode?: unknown } | null)?.mode;
    const text = (body as { text?: unknown } | null)?.text;

    if (typeof mode !== "string" || !(MODES as readonly string[]).includes(mode)) {
      return NextResponse.json({ error: "Invalid assistant mode." }, { status: 400 });
    }

    let rateLimitActorId: string;
    if (mode === "admin") {
      const admin = await getAdminPrincipal();
      if (!admin) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (!hasAdminPermission(admin, "disputes.read")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      rateLimitActorId = `admin:${admin.id}`;
    } else {
      const session = await auth();
      if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (mode === "profile" && session.user.role !== "worker") {
        return NextResponse.json(
          { error: "Profile drafting is reserved for worker accounts." },
          { status: 403 },
        );
      }
      rateLimitActorId = `user:${session.user.id}`;
    }

    if (isRateLimited(rateLimitActorId)) {
      return NextResponse.json(
        { error: "Too many assistant requests. Please try again later." },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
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
