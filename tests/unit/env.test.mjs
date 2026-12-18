import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const { validateProductionEnvironment } = await import("../../lib/env.ts");

const VALID = {
  DATABASE_URL: "postgresql://user:pass@host.example/db",
  NEON_AUTH_BASE_URL: "https://auth.skid.example",
  NEON_AUTH_COOKIE_SECRET: "a".repeat(40),
  NEXT_PUBLIC_APP_URL: "https://skid.example",
  CORS_ALLOWED_ORIGINS: "https://skid.example",
  CHAPA_SECRET_KEY: "real-secret",
  CHAPA_WEBHOOK_SECRET: "real-webhook-secret",
  ADMIN_SESSION_SECRET: "b".repeat(40),
  CLOUDINARY_CLOUD_NAME: "skid-cloud",
  CLOUDINARY_API_KEY: "123456",
  CLOUDINARY_API_SECRET: "cloud-secret",
  OWNER_SUPER_ADMIN_EMAIL: "owner@skid.example",
  FIN_HMAC_KEY: "0".repeat(64),
  FIN_ENCRYPTION_KEYS: `v1:${"1".repeat(64)}`,
};
const KEYS = [...Object.keys(VALID), "VERCEL_ENV", "NODE_ENV", "NEXT_PHASE",
  "ALLOW_DEV_ADMIN_SEED", "CHAPA_WEBHOOK_URL", "FIN_ENCRYPTION_KEY"];
let saved;
beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
});
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});
const setProd = (overrides = {}) => {
  Object.assign(process.env, VALID, { VERCEL_ENV: "production" }, overrides);
};

test("env: valid production config passes", () => {
  setProd();
  assert.doesNotThrow(() => validateProductionEnvironment());
});

test("env: preview and development skip strict validation (previews must boot)", () => {
  process.env.VERCEL_ENV = "preview";
  assert.doesNotThrow(() => validateProductionEnvironment());
  delete process.env.VERCEL_ENV;
  process.env.NODE_ENV = "development";
  assert.doesNotThrow(() => validateProductionEnvironment());
});

test("env: missing production secrets fail closed and are named", () => {
  setProd();
  delete process.env.ADMIN_SESSION_SECRET;
  delete process.env.OWNER_SUPER_ADMIN_EMAIL;
  assert.throws(() => validateProductionEnvironment(), /ADMIN_SESSION_SECRET/);
  assert.throws(() => validateProductionEnvironment(), /OWNER_SUPER_ADMIN_EMAIL/);
});

test("env: placeholder values are treated as missing", () => {
  setProd({ CHAPA_WEBHOOK_SECRET: "your_webhook_secret" });
  assert.throws(() => validateProductionEnvironment(), /CHAPA_WEBHOOK_SECRET/);
});

test("env: admin secret must be long and differ from the auth secret", () => {
  setProd({ ADMIN_SESSION_SECRET: "short" });
  assert.throws(() => validateProductionEnvironment(), /ADMIN_SESSION_SECRET/);
  setProd({ ADMIN_SESSION_SECRET: VALID.NEON_AUTH_COOKIE_SECRET });
  assert.throws(() => validateProductionEnvironment(), /must differ/);
});

test("env: wildcard or non-https CORS origins are rejected", () => {
  setProd({ CORS_ALLOWED_ORIGINS: "*" });
  assert.throws(() => validateProductionEnvironment(), /CORS_ALLOWED_ORIGINS/);
  setProd({ CORS_ALLOWED_ORIGINS: "http://skid.example" });
  assert.throws(() => validateProductionEnvironment(), /CORS_ALLOWED_ORIGINS/);
});

test("env: invalid FIN keys are rejected", () => {
  setProd({ FIN_HMAC_KEY: "not-a-key" });
  assert.throws(() => validateProductionEnvironment(), /FIN_HMAC_KEY/);
  setProd({ FIN_ENCRYPTION_KEYS: "v1:short" });
  assert.throws(() => validateProductionEnvironment(), /FIN_ENCRYPTION/);
});

test("env: dangerous maintenance flags cannot be on in production", () => {
  setProd({ ALLOW_DEV_ADMIN_SEED: "true" });
  assert.throws(() => validateProductionEnvironment(), /ALLOW_DEV_ADMIN_SEED/);
});
