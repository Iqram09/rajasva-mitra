/**
 * Captures the README screenshots from a running instance seeded with demo data.
 *
 *   npm run build && npx next start -p 3200      (in another terminal, after `npm run db:reset`)
 *   SCREENSHOT_URL=http://localhost:3200 npx tsx scripts/screenshots.ts
 */
import { chromium, devices, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const BASE = process.env.SCREENSHOT_URL ?? "http://localhost:3200";
const OUT = process.env.SCREENSHOT_DIR ?? "docs/screenshots";

async function login(page: Page, role: string, locale = "en") {
  await page.context().clearCookies();
  await page.goto(`${BASE}/${locale}/login`);
  await page.waitForLoadState("networkidle");
  await page.getByTestId(`demo-${role}`).click();
  await page.getByTestId("login-submit").click();
  await page.waitForURL(`**/${locale}/dashboard`);
}

async function open(page: Page, name: string, locale = "en") {
  await page.goto(`${BASE}/${locale}/applications?q=${encodeURIComponent(name)}`);
  await page.getByTestId("application-row").filter({ hasText: name }).first().getByRole("link").first().click();
  await page.getByTestId("application-header").waitFor();
}

async function shot(page: Page, file: string, fullPage = false) {
  await page.waitForLoadState("networkidle");
  // Streaming pages show skeletons first; wait until the real content has replaced them.
  await page.waitForFunction(() => !document.querySelector('main [data-slot="skeleton"], main [aria-busy="true"]'), null, {
    timeout: 20_000,
  });
  await page.screenshot({ path: `${OUT}/${file}`, fullPage });
  console.log(`saved ${file}`);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await desktop.newPage();

  await page.goto(`${BASE}/hi/login`);
  await shot(page, "01-login-hindi.png");

  await login(page, "clerk", "hi");
  await shot(page, "02-dashboard-hindi.png");

  await login(page, "clerk", "en");
  await shot(page, "03-dashboard-english.png");

  await page.goto(`${BASE}/en/applications`);
  await shot(page, "04-applications.png");

  await open(page, "Kavita Shinde");
  await page.locator("#ai").scrollIntoViewIfNeeded();
  await page.getByTestId("run-DOCUMENT_ANALYSIS").click();
  await page.getByTestId("ai-result-DOCUMENT_ANALYSIS").first().waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "05-application-workspace.png");
  await page.locator("#verification").scrollIntoViewIfNeeded();
  await shot(page, "06-verification-checklist.png");

  await login(page, "reviewer", "en");
  await open(page, "Arjun Yadav");
  await page.getByTestId("run-INCOME_REVIEW").click();
  await page.getByTestId("ai-result-INCOME_REVIEW").first().waitFor();
  await page.getByTestId("income-ledger").scrollIntoViewIfNeeded();
  await shot(page, "07-income-review.png");

  await login(page, "officer", "en");
  await open(page, "Pooja Salunkhe");
  await page.getByTestId("run-CASE_SUMMARY").click();
  await page.getByTestId("ai-result-CASE_SUMMARY").first().waitFor();
  await shot(page, "08-final-review-summary.png");
  await page.getByTestId("timeline").scrollIntoViewIfNeeded();
  await shot(page, "09-audit-timeline.png");

  await page.goto(`${BASE}/en/analytics`);
  await shot(page, "10-analytics.png", true);

  await login(page, "clerk", "mr");
  await shot(page, "11-dashboard-marathi.png");

  const mobile = await browser.newContext({ ...devices["Pixel 7"] });
  const m = await mobile.newPage();
  await login(m, "clerk", "hi");
  await shot(m, "12-mobile-dashboard-hindi.png");
  await m.goto(`${BASE}/hi/applications?q=Kavita`);
  await m.getByTestId("application-card").first().click();
  await m.getByTestId("application-header").waitFor();
  await shot(m, "13-mobile-application-hindi.png");

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
