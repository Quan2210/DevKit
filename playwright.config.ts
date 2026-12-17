import { defineConfig, devices } from "@playwright/test";
import { BASE_PATH, BASE_URL, ORIGIN } from "./tests/e2e/env";

// E2E runs against the staged static build, served like GitHub Pages.
// Build first: VITE_BASE=/DevKit/ VITE_SITE_URL=https://quan2210.github.io npm run build
// Locally without a downloaded Chromium: PW_CHANNEL=msedge (or chrome) npm run test:e2e
// It reuses a server already listening on the port, so build before running to test the latest code.
// PW_BROWSERS=all also runs Firefox and WebKit (npx playwright install firefox webkit first).
const crossBrowser = process.env.PW_BROWSERS === "all";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    channel: process.env.PW_CHANNEL || undefined,
    trace: "retain-on-failure",
  },
  projects: crossBrowser
    ? [
        { name: "chromium", use: { ...devices["Desktop Chrome"] } },
        { name: "firefox", use: { ...devices["Desktop Firefox"], channel: undefined } },
        { name: "webkit", use: { ...devices["Desktop Safari"], channel: undefined } },
      ]
    : undefined,
  webServer: {
    command: `node scripts/serve.mjs stage ${new URL(ORIGIN).port || 4173}`,
    url: BASE_URL,
    reuseExistingServer: true,
    env: { VITE_BASE: BASE_PATH, VITE_SITE_URL: "https://quan2210.github.io" },
  },
});
