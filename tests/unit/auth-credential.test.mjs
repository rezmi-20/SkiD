import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { hashCredentialPassword } from "../../lib/auth/credential-password.ts";

test("credential password hash matches better-auth scrypt format and verifies cleanly", async () => {
  const { verifyPassword } = await import(
    "file:///" + path.join(process.cwd(), "node_modules/better-auth/dist/crypto/password.mjs").replace(/\\/g, "/")
  );

  const hash = hashCredentialPassword("DireSkill#2026");
  assert.equal(hash.length, 161);
  assert.match(hash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);

  const valid = await verifyPassword({ hash, password: "DireSkill#2026" });
  const invalid = await verifyPassword({ hash, password: "WrongPassword#2026" });
  assert.equal(valid, true);
  assert.equal(invalid, false);
});
