import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

process.env.PLAYWRIGHT_BROWSERS_PATH ||= ".ms-playwright";

const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";
const parsedBaseUrl = new URL(baseURL);
const webServerHost = parsedBaseUrl.hostname;
const webServerPort = parsedBaseUrl.port || (parsedBaseUrl.protocol === "https:" ? "443" : "80");
// Use Playwright's managed browser by default (works on Linux/macOS/CI).
// PLAYWRIGHT_CHROMIUM_EXECUTABLE overrides it; the old Windows cache path is
// only used when it actually exists on this machine.
const windowsCacheExecutable = resolve(
  process.cwd(),
  ".ms-playwright",
  "chromium-1228",
  "chrome-win64",
  "chrome.exe",
);
const chromiumExecutable =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
  (existsSync(windowsCacheExecutable) ? windowsCacheExecutable : undefined);

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL,
    launchOptions: chromiumExecutable ? { executablePath: chromiumExecutable } : {},
    trace: "on-first-retry",
  },
  webServer: {
    command: `npx next dev --hostname ${webServerHost} --port ${webServerPort}`,
    url: baseURL,
    reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === "true",
    timeout: 120000,
  },
});
