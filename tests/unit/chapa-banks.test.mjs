import test from "node:test";
import assert from "node:assert/strict";
import { ChapaApiError, isChapaKeyRotationError, normalizeChapaBankList, normalizeChapaError } from "../../lib/chapa.ts";

test("normalizeChapaBankList normalizes numeric id/code and classifies mobile money", () => {
  const result = normalizeChapaBankList([
    { id: 946, name: "Commercial Bank of Ethiopia", swift: "CBETETAA", acct_length: 13, is_mobilemoney: null, currency: "ETB" },
    { id: 855, code: "telebirr", name: "telebirr", swift: "TELEETAA", acct_length: 10, is_mobilemoney: 1, currency: "ETB" },
    { id: 128, name: "CBEBirr", swift: "CBEBETAA", acct_length: 10, is_mobilemoney: true, currency: "ETB" },
    { id: 999, name: "USD Wire Bank", currency: "USD" },
  ]);

  assert.equal(result.length, 3);
  const cbe = result.find((b) => b.code === "946");
  const telebirr = result.find((b) => b.code === "855");
  const cbebirr = result.find((b) => b.code === "128");
  assert.ok(cbe && !cbe.isMobileMoney && cbe.acctLength === 13);
  assert.ok(telebirr && telebirr.isMobileMoney && telebirr.code === "855");
  assert.ok(cbebirr && cbebirr.isMobileMoney);
});

test("isChapaKeyRotationError detects 401/403 and rotation prompt", () => {
  assert.equal(isChapaKeyRotationError("Please rotate your API key and try again.", 403), true);
  assert.equal(isChapaKeyRotationError("Some network timeout", 502), false);
});

test("normalizeChapaError wraps SDK HttpException errors into ChapaApiError", () => {
  const sdkError = Object.assign(new Error("Please rotate your API key and try again."), { status: 403 });
  assert.throws(
    () => normalizeChapaError(sdkError),
    (err) => err instanceof ChapaApiError && err.status === 403 && isChapaKeyRotationError(err.message, err.status),
  );
});
