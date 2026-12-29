import { test } from "node:test";
import assert from "node:assert/strict";

const { moneyStateIndex } = await import("../../lib/money-state.ts");

test("money state: full lifecycle maps to timeline positions", () => {
  assert.equal(moneyStateIndex("agreed").index, 0);
  assert.equal(moneyStateIndex("held").index, 1);
  assert.equal(moneyStateIndex("initiated").index, 1);
  assert.equal(moneyStateIndex("in_progress").index, 2);
  assert.equal(moneyStateIndex("completion_requested").index, 3);
  assert.equal(moneyStateIndex("released").index, 4);
  assert.equal(moneyStateIndex("paid").index, 4);
});

test("money state: disputed money is frozen at confirm with danger tone", () => {
  for (const s of ["disputed", "frozen", "chargeback"]) {
    assert.deepEqual(moneyStateIndex(s), { index: 3, tone: "danger" });
  }
});

test("money state: unknown/empty status falls back to agreed, case-insensitive", () => {
  assert.equal(moneyStateIndex(null).index, 0);
  assert.equal(moneyStateIndex(undefined).index, 0);
  assert.equal(moneyStateIndex("RELEASED").index, 4);
  assert.equal(moneyStateIndex("whatever").tone, "default");
});
