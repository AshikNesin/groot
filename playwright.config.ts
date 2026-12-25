import { existsSync } from "node:fs";
import { chromium, defineConfig, devices } from "@playwright/test";

// PLAYWRIGHT_CHROMIUM_PATH wins; otherwise Playwright's own build, falling back
// to a preinstalled Chromium (cloud and CI images) when that is missing.
function chromiumPath(): string | undefined {
  const explicit = process.env.PLAYWRIGHT_CHROMIUM_PATH;
  if (explicit) return explicit;
  const preinstalled = "/opt/pw-browsers/chromium";
  if (!existsSync(chromium.executablePath()) && existsSync(preinstalled)) return preinstalled;
  return undefined;
}

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false, // Run sequentially to avoid browser conflicts
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1, // Single worker to avoid parallel browser issues
  reporter: "html",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    // Use headed mode for local development (works better on macOS)
    headless: !!process.env.CI,
    launchOptions: { executablePath: chromiumPath() },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    // Start the dev server directly via tsx rather than through `pnpm dev`.
    // E2e runs on its own throwaway SQLite file — wiped each run, then
    // migrations + todo seed run first; global setup creates this run's user
    // through /setup with a random password — so it never depends on (or
    // disturbs) the developer's `data/dev.db`.
    command:
      "rm -f data/e2e.db data/e2e.db-shm data/e2e.db-wal && " +
      "DATABASE_URL=file:./data/e2e.db pnpm exec tsx scripts/seed.ts && " +
      "DATABASE_URL=file:./data/e2e.db pnpm exec tsx watch --max-old-space-size=512 apps/web/src/server/entry.node.ts",
    url: "http://localhost:3000",
    // Never reuse a server: an existing database has its own account and no
    // shared credentials exist to log in with.
    reuseExistingServer: false,
    timeout: 120 * 1000,
  },
});
