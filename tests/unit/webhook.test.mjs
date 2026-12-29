import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.CHAPA_SECRET_KEY = "unit-test-secret-key";
process.env.CHAPA_WEBHOOK_SECRET = "unit-test-webhook-secret";

const { verifyChapaWebhookSignature, extractChapaSubaccountId } = await import(
  "../../lib/chapa.ts"
);

const body = JSON.stringify({ tx_ref: "skid-test-1", status: "success", amount: "4500" });
const sign = (b, secret = process.env.CHAPA_WEBHOOK_SECRET) =>
  crypto.createHmac("sha256", secret).update(b).digest("hex");

test("webhook: accepts a valid body-bound HMAC signature", () => {
  assert.equal(verifyChapaWebhookSignature(body, [sign(body)]), true);
});

test("webhook: rejects a signature for a different body (tampered amount)", () => {
  const tampered = JSON.stringify({ tx_ref: "skid-test-1", status: "success", amount: "1" });
  assert.equal(verifyChapaWebhookSignature(tampered, [sign(body)]), false);
});

test("webhook: rejects the static hash of the secret (old forgery vector)", () => {
  const staticHash = crypto
    .createHash("sha256")
    .update(process.env.CHAPA_WEBHOOK_SECRET)
    .digest("hex");
  assert.equal(verifyChapaWebhookSignature(body, [staticHash]), false);
});

test("webhook: rejects wrong secret, empty and garbage signatures", () => {
  assert.equal(verifyChapaWebhookSignature(body, [sign(body, "attacker-secret")]), false);
  assert.equal(verifyChapaWebhookSignature(body, []), false);
  assert.equal(verifyChapaWebhookSignature(body, [null, ""]), false);
  assert.equal(verifyChapaWebhookSignature(body, ["not-hex"]), false);
});

test("webhook: accepts when one of several provided signatures matches", () => {
  assert.equal(verifyChapaWebhookSignature(body, ["deadbeef", sign(body)]), true);
  assert.equal(verifyChapaWebhookSignature(body, [`deadbeef, ${sign(body)}`]), true);
});

test("extractChapaSubaccountId handles string, object and missing data", () => {
  assert.equal(extractChapaSubaccountId({ data: "sub_123" }), "sub_123");
  assert.equal(extractChapaSubaccountId({ data: { id: "sub_1" } }), "sub_1");
  assert.equal(extractChapaSubaccountId({ data: { subaccount_id: "sub_2" } }), "sub_2");
  assert.equal(extractChapaSubaccountId({ data: {} }), null);
  assert.equal(extractChapaSubaccountId({}), null);
});
