import { test } from "node:test";
import assert from "node:assert/strict";

delete process.env.AI_PROVIDER_API_KEY;
delete process.env.AI_MODEL;
process.env.AI_ASSIST_ENABLED = "true";

const {
  assistJobDraft,
  assistSupportAnswer,
  detectTrade,
  fallbackJobDraft,
  fallbackSupportAnswer,
  fallbackProfileDraft,
  fallbackContractSummary,
  fallbackChatAssist,
  fallbackAdminSummary,
} = await import("../../lib/ai-assist.ts");
const { CircuitBreaker, ProviderUnavailableError, redactSensitiveText } =
  await import("../../lib/provider-resilience.ts");
const { detectChatSafety } = await import("../../lib/chat-safety.ts");

test("ai fallback: plumbing text drafts a plumber job without a provider", async () => {
  const result = await assistJobDraft("My kitchen sink is leaking badly", "en");
  assert.equal(result.source, "fallback");
  assert.equal(result.degraded, false);
  assert.equal(result.data.category, "Plumber");
  assert.ok(result.data.title.length >= 5);
  assert.ok(result.data.description.length >= 30);
});

test("ai fallback: trade detection covers electrical and Amharic keywords", () => {
  assert.equal(detectTrade("the socket has no power").category, "Electrician");
  assert.equal(detectTrade("ቧንቧው እየፈሰሰ ነው").category, "Plumber");
  assert.equal(detectTrade("something is broken").category, "General");
});

test("ai fallback: draft never invents a price", () => {
  const draft = fallbackJobDraft("paint my living room wall");
  assert.equal(draft.category, "Painter");
  assert.ok(!/ETB|birr|\d+\s*(per|\/)\s*hour/i.test(draft.description));
});

test("ai fallback: support answers cover payment and dispute topics", async () => {
  const payment = await assistSupportAnswer("How does Chapa payment work?", "en");
  assert.equal(payment.source, "fallback");
  assert.match(payment.data.answer, /held until you confirm/);

  const unknown = fallbackSupportAnswer("What is the weather tomorrow?");
  assert.match(unknown, /support ticket/);
});

test("resilience: sensitive text is redacted while ISO dates are preserved", () => {
  const redacted = redactSensitiveText(
    "Call me on 0911234567 or 0712345678 or mail test@example.com, FIN 1234 5678 9012, completion 2026-12-30",
  );
  assert.ok(!redacted.includes("0911234567"));
  assert.ok(!redacted.includes("0712345678"));
  assert.ok(!redacted.includes("test@example.com"));
  assert.ok(!redacted.includes("1234 5678 9012"));
  assert.ok(redacted.includes("2026-12-30"));
});

test("resilience: circuit opens after repeated failures and fails fast", async () => {
  let now = 1_000;
  const breaker = new CircuitBreaker("test provider", {
    failureThreshold: 2,
    cooldownMs: 60_000,
    now: () => now,
  });
  const fail = async () => {
    throw new Error("provider down");
  };
  await assert.rejects(breaker.run(fail));
  await assert.rejects(breaker.run(fail));
  assert.equal(breaker.state, "open");
  await assert.rejects(breaker.run(async () => "ok"), ProviderUnavailableError);

  now += 61_000;
  assert.equal(breaker.state, "half-open");
  assert.equal(await breaker.run(async () => "recovered"), "recovered");
  assert.equal(breaker.state, "closed");
});

test("phase2 profile: extracts skills and years without inventing", () => {
  const draft = fallbackProfileDraft("I fix pipes and sinks, 6 years experience");
  assert.ok(draft.skills.includes("Plumbing"));
  assert.match(draft.bio, /6 years/);
});

test("phase2 contract: preserves ISO completion date and flags advance off-platform payments", () => {
  const flagged = fallbackContractSummary("Fix the roof. Pay me directly by Telebirr before starting.");
  assert.ok(flagged.risks.some((r) => /outside SkiD|advance/i.test(r)));

  const complete = fallbackContractSummary(
    "Repair kitchen sink leak including replacing the trap. Amount: 4500 ETB. Completion date: 2027-01-12. Materials: worker provides tools, client provides parts.",
  );
  assert.match(complete.risks[0], /No obvious gaps/);
});

test("phase2 chat: safety flags off-platform payment in en/am/om", () => {
  assert.ok(detectChatSafety("send the money to my Telebirr", "en").length > 0);
  assert.ok(detectChatSafety("send the money to my Telebirr", "am").some((f) => /SkiD/.test(f.message)));
  assert.ok(detectChatSafety("send the money to my Telebirr", "om").some((f) => /SkiD/.test(f.message)));
  assert.equal(detectChatSafety("See you at 9am tomorrow").length, 0);
  const assist = fallbackChatAssist("pay me directly in cash");
  assert.equal(assist.translation, null);
  assert.ok(assist.flags.length > 0);
});

test("phase2 admin: summary plus human-decision checklist", () => {
  const result = fallbackAdminSummary("Worker says job finished. Client says leak remains. Payment is held.");
  assert.match(result.summary, /Worker says/);
  assert.ok(result.checklist.some((c) => /both sides/i.test(c)));
});
