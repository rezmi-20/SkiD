import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getOfflineHomeDestination } from "../../lib/offline-session.ts";

test("offline home destination maps client to /client/dashboard, worker to /worker/dashboard, and guests to /login", () => {
  assert.equal(getOfflineHomeDestination("client"), "/client/dashboard");
  assert.equal(getOfflineHomeDestination("worker"), "/worker/dashboard");
  assert.equal(getOfflineHomeDestination(null), "/login");
});

test("service worker caches public shell routes and separates session cache cleanly", () => {
  const sw = fs.readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
  assert.match(sw, /PUBLIC_SHELL_ROUTES\s*=\s*\[[\s\S]*?"\/"[\s\S]*?"\/login"[\s\S]*?"\/register\/client"[\s\S]*?"\/register\/worker"/);
  assert.match(sw, /SESSION_CACHE\s*=\s*"direskill-session-v1"/);
  assert.match(sw, /CLEAR_USER_CACHE/);
  assert.match(sw, /pathname\.startsWith\("\/api\/"\)/);
  assert.match(sw, /pathname\.startsWith\("\/admin"\)/);
});
