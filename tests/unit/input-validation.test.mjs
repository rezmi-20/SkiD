import { test } from "node:test";
import assert from "node:assert/strict";

const {
  TEXT_ONLY_NAME_REGEX,
  sanitizeTextOnlyInput,
  sanitizeDigitsOnly,
  sanitizeDecimalInput,
  sanitizePositiveDecimalInput,
  sanitizeSignedInteger,
} = await import("../../lib/input-validation.ts");

test("sanitizeTextOnlyInput strips digits and disallowed symbols while keeping English, Amharic, and Afaan Oromoo names", () => {
  assert.equal(sanitizeTextOnlyInput("Abebe Bikila123!@#"), "Abebe Bikila");
  assert.equal(sanitizeTextOnlyInput("አበበ በቂላ 99"), "አበበ በቂላ ");
  assert.equal(sanitizeTextOnlyInput("Caaltuu Oromoo's-Name 42"), "Caaltuu Oromoo's-Name ");
  assert.equal(TEXT_ONLY_NAME_REGEX.test("Abebe Bikila"), true);
  assert.equal(TEXT_ONLY_NAME_REGEX.test("ረመዳን ሰይድ"), true);
  assert.equal(TEXT_ONLY_NAME_REGEX.test("Abebe 123"), false);
  assert.equal(TEXT_ONLY_NAME_REGEX.test("12345"), false);
});

test("sanitizeDigitsOnly keeps digits only up to maxLength", () => {
  assert.equal(sanitizeDigitsOnly("091-122-3344abc", 10), "0911223344");
  assert.equal(sanitizeDigitsOnly("FIN-1234 5678 9012 extra", 12), "123456789012");
  assert.equal(sanitizeDigitsOnly("letters only"), "");
});

test("sanitizeDecimalInput and sanitizePositiveDecimalInput restrict non-numeric characters", () => {
  assert.equal(sanitizeDecimalInput("-9.5931abc"), "-9.5931");
  assert.equal(sanitizeDecimalInput("9..5e10"), "9.510");
  assert.equal(sanitizePositiveDecimalInput("-4500.50 ETB"), "4500.50");
  assert.equal(sanitizePositiveDecimalInput("abc"), "");
});

test("sanitizeSignedInteger supports optional leading minus and digits only", () => {
  assert.equal(sanitizeSignedInteger("-12abc"), "-12");
  assert.equal(sanitizeSignedInteger("4-2"), "42");
  assert.equal(sanitizeSignedInteger("1e5"), "15");
});
