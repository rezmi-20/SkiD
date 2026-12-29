import { test } from "node:test";
import assert from "node:assert/strict";

// No provider configured: the local fallback must answer on its own.
delete process.env.AI_PROVIDER_API_KEY;
delete process.env.AI_MODEL;
process.env.AI_ASSIST_ENABLED = "true";

const {
  assistJobDraft,
  assistSupportAnswer,
  detectTrade,
  fallbackJobDraft,
  fallbackSupportAnswer,
} = await import("../../lib/ai-assist.ts");
const { CircuitBreaker, ProviderUnavailableError, redactSensitiveText } =
  await import("../../lib/provider-resilience.ts");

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

test("resilience: sensitive text is redacted before leaving the system", () => {
  const redacted = redactSensitiveText(
    "Call me on 0911234567 or mail me at test@example.com, FIN 1234 5678 9012",
  );
  assert.ok(!redacted.includes("0911234567"));
  assert.ok(!redacted.includes("test@example.com"));
  assert.ok(!redacted.includes("1234 5678 9012"));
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
