import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const {
  issueHumanChallenge,
  verifyHumanSubmission,
  checkEndpointRateLimit,
  clearChallengeNoncesForTest,
} = await import("../../lib/human-verification.ts");

beforeEach(() => {
  clearChallengeNoncesForTest();
});

function solveQuestion(question) {
  const parts = question.trim().split(/\s+/);
  const a = Number(parts[0]);
  const op = parts[1];
  const b = Number(parts[2]);
  return String(op === "+" ? a + b : a - b);
}

test("human challenge: valid answer after min delay succeeds once and rejects replay", async () => {
  const issuedAt = 1_000_000;
  const challenge = issueHumanChallenge("login", issuedAt);
  const answer = solveQuestion(challenge.question);

  const ok = await verifyHumanSubmission({
    purpose: "login",
    token: challenge.token,
    answer,
    honeypot: "",
    nowMs: issuedAt + 1_200,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.provider, "builtin");

  // Replay with same challenge token must fail
  const replay = await verifyHumanSubmission({
    purpose: "login",
    token: challenge.token,
    answer,
    honeypot: "",
    nowMs: issuedAt + 1_500,
  });
  assert.equal(replay.ok, false);
  assert.match(replay.error || "", /already used/i);
});

test("human challenge: rejects wrong answer, honeypot, too-fast bot, and purpose mismatch", async () => {
  const issuedAt = 2_000_000;
  const challenge = issueHumanChallenge("register_client", issuedAt);
  const answer = solveQuestion(challenge.question);

  const honeypot = await verifyHumanSubmission({
    purpose: "register_client",
    token: challenge.token,
    answer,
    honeypot: "https://bot-spam.example",
    nowMs: issuedAt + 1_200,
  });
  assert.equal(honeypot.ok, false);

  const tooFast = await verifyHumanSubmission({
    purpose: "register_client",
    token: challenge.token,
    answer,
    honeypot: "",
    nowMs: issuedAt + 100,
  });
  assert.equal(tooFast.ok, false);

  const wrongPurpose = await verifyHumanSubmission({
    purpose: "admin_login",
    token: challenge.token,
    answer,
    honeypot: "",
    nowMs: issuedAt + 1_200,
  });
  assert.equal(wrongPurpose.ok, false);

  const wrongAnswer = await verifyHumanSubmission({
    purpose: "register_client",
    token: challenge.token,
    answer: "999",
    honeypot: "",
    nowMs: issuedAt + 1_200,
  });
  assert.equal(wrongAnswer.ok, false);
});

test("human challenge: rate limiter blocks after threshold", () => {
  for (let i = 0; i < 3; i += 1) {
    assert.equal(checkEndpointRateLimit("test:1.2.3.4", 3, 60_000), false);
  }
  assert.equal(checkEndpointRateLimit("test:1.2.3.4", 3, 60_000), true);
});

test("human challenge: recaptcha mode activates with RECAPTCHA_SITE_KEY or NEXT_PUBLIC alias", () => {
  const prevPlain = process.env.RECAPTCHA_SITE_KEY;
  const prevSite = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
  const prevSec = process.env.RECAPTCHA_SECRET_KEY;
  try {
    delete process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
    process.env.RECAPTCHA_SITE_KEY = "plain-site-key-test";
    process.env.RECAPTCHA_SECRET_KEY = "secret-key-test";
    const issued = issueHumanChallenge("login", 3_000_000);
    assert.equal(issued.mode, "recaptcha");
    assert.equal(issued.recaptchaSiteKey, "plain-site-key-test");
    assert.ok(issued.token);
  } finally {
    if (prevPlain === undefined) delete process.env.RECAPTCHA_SITE_KEY;
    else process.env.RECAPTCHA_SITE_KEY = prevPlain;
    if (prevSite === undefined) delete process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
    else process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY = prevSite;
    if (prevSec === undefined) delete process.env.RECAPTCHA_SECRET_KEY;
    else process.env.RECAPTCHA_SECRET_KEY = prevSec;
  }
});
