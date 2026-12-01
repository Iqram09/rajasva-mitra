import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE_URL = `http://localhost:${PORT}`;
const E2E_DB = process.env.E2E_DATABASE_URL;
// Locally use the installed Google Chrome; CI installs Playwright's Chromium.
const channel = process.env.CI ? undefined : "chrome";

/** Environment for the app under test: its own database and storage, demo AI. */
export const e2eEnv = {
  DATABASE_URL: E2E_DB ?? "",
  DIRECT_URL: E2E_DB ?? "",
  AUTH_SECRET: process.env.AUTH_SECRET || "e2e-secret-0123456789abcdefghijklmnopqrstuvwxyz",
  AI_MODE: "demo",
  STORAGE_DRIVER: "local",
  LOCAL_STORAGE_DIR: ".data/e2e-uploads",
  DEMO_MODE: "true",
  PORT: String(PORT),
};

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // The suite shares one seeded database and walks applications through the workflow in order.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      testIgnore: /mobile\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], channel, viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      testMatch: /mobile\.spec\.ts/,
      use: { ...devices["Pixel 7"], channel },
    },
  ],
  webServer: {
    command: process.env.E2E_SKIP_BUILD ? "npx next start" : "npx next build && npx next start",
    url: `${BASE_URL}/hi/login`,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    env: e2eEnv,
  },
});
