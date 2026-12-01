/**
 * Captures the README "How to use" screenshots by walking one fictional application
 * (Vijay More) through the full workflow in the real UI. Run against a LOCAL instance
 * seeded with demo data — it changes data (it approves the application):
 *
 *   npm run db:reset
 *   npm run build && npx next start -p 3200        (another terminal; AI_MODE=live for real Gemini output)
 *   SCREENSHOT_URL=http://localhost:3200 npx tsx scripts/screenshots.ts
 */
import { chromium, devices, type Locator, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const BASE = process.env.SCREENSHOT_URL ?? "http://localhost:3200";
const OUT = process.env.SCREENSHOT_DIR ?? "docs/screenshots";
const APPLICANT = "Vijay More";
const AI_TIMEOUT = 90_000;

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  // Streaming pages show skeletons first; wait until the real content has replaced them.
  await page.waitForFunction(() => !document.querySelector('main [data-slot="skeleton"], main [aria-busy="true"]'), null, {
    timeout: 20_000,
  });
}

async function shot(page: Page, file: string, opts: { fullPage?: boolean } = {}) {
  await settle(page);
  await page.screenshot({ path: `${OUT}/${file}`, fullPage: opts.fullPage });
  console.log(`saved ${file}`);
}

async function shotOf(target: Locator, file: string) {
  await target.scrollIntoViewIfNeeded();
  await target.screenshot({ path: `${OUT}/${file}` });
  console.log(`saved ${file}`);
}

async function login(page: Page, role: string, locale = "en") {
  await page.context().clearCookies();
  await page.goto(`${BASE}/${locale}/login`);
  await page.waitForLoadState("networkidle");
  await page.getByTestId(`demo-${role}`).click();
  await page.getByTestId("login-submit").click();
  await page.waitForURL(`**/${locale}/dashboard`);
}

async function openCase(page: Page, locale = "en") {
  await page.goto(`${BASE}/${locale}/applications?q=${encodeURIComponent(APPLICANT)}`);
  await settle(page);
  const row = page.getByTestId("application-row").filter({ hasText: APPLICANT }).first();
  await row.getByRole("link").first().click();
  await page.getByTestId("application-header").waitFor();
  await settle(page);
}

async function verifyAllChecks(page: Page) {
  const rows = page.locator('[data-testid^="check-"][data-result]');
  for (let i = 0; i < (await rows.count()); i++) {
    const row = rows.nth(i);
    if ((await row.getAttribute("data-result")) === "VERIFIED") continue;
    const type = (await row.getAttribute("data-testid"))!.replace("check-", "");
    const button = page.getByTestId(`set-${type}-VERIFIED`);
    if (!(await button.isVisible())) continue;
    await button.click();
    await page.locator(`[data-testid="check-${type}"][data-result="VERIFIED"]`).first().waitFor();
  }
}

/** Runs an AI task; if the provider is briefly unavailable, retries like an officer would ("Run again"). */
async function runAI(page: Page, task: string, attempts = 3) {
  for (let i = 1; i <= attempts; i++) {
    await page.getByTestId(`run-${task}`).click();
    await page.getByTestId(`ai-result-${task}`).first().waitFor({ timeout: AI_TIMEOUT });
    await settle(page);
    const failed = await page.getByTestId(`ai-result-${task}`).first().getByRole("status").count();
    if (!failed) return;
    console.log(`  ${task}: provider unavailable (attempt ${i}/${attempts})`);
    await page.waitForTimeout(5000);
  }
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await desktop.newPage();

  // 1. Sign in
  await page.goto(`${BASE}/en/login`);
  await page.waitForLoadState("networkidle");
  await page.getByTestId("demo-clerk").click();
  await shot(page, "01-sign-in.png");
  await page.getByTestId("login-submit").click();
  await page.waitForURL("**/en/dashboard");

  // 2. Overview
  await shot(page, "02-overview.png");

  // 3. Find the application
  await page.goto(`${BASE}/en/applications?status=DOCUMENT_VERIFICATION`);
  await shot(page, "03-find-application.png");

  // 4. Open the case
  await openCase(page);
  await shot(page, "04-case-workspace.png");

  // 5. Review documents
  await page.locator("#documents").scrollIntoViewIfNeeded();
  await page.getByTestId("preview-doc").first().click();
  await page.getByRole("dialog").waitFor();
  // The embedded PDF viewer keeps connections open, so "network idle" never arrives here.
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/05-document-preview.png` });
  console.log("saved 05-document-preview.png");
  // Escape would go to the PDF viewer (it holds focus), so use the dialog's close button.
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });

  // 6. AI document analysis (live Gemini when AI_MODE=live)
  await runAI(page, "DOCUMENT_ANALYSIS");
  await shotOf(page.locator("#ai"), "06-ai-document-analysis.png");

  // 7. Verification checklist
  await verifyAllChecks(page);
  await shotOf(page.locator("#verification"), "07-checklist.png");

  // 8. Forward to the Awwal Karkun
  await page.getByTestId("cmd-FORWARD").click();
  await page.getByTestId("action-reason").fill("All documents verified against the originals presented at the counter.");
  await shot(page, "08-forward.png");
  await page.getByTestId("action-submit").click();
  await page.locator('[data-testid="application-header"][data-status="SECONDARY_REVIEW"]').waitFor();

  // 9. Awwal Karkun: income ledger + AI income review
  await login(page, "reviewer");
  await openCase(page);
  await page.getByTestId("add-income").click();
  await page.getByLabel("Description (earner and payer)").fill("Vijay More — Shield Security Services");
  await page.getByLabel("Period").selectOption("MONTHLY");
  await page.getByLabel("Amount (₹)").fill("16500");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByTestId("income-status").filter({ hasText: "Matches" }).waitFor();
  await shotOf(page.locator("#income"), "09-income-ledger.png");
  await runAI(page, "INCOME_REVIEW");
  await shotOf(page.locator(`[aria-labelledby="ai-INCOME_REVIEW"]`), "10-ai-income-review.png");
  await verifyAllChecks(page);
  await page.getByTestId("cmd-FORWARD").click();
  await page.getByTestId("action-submit").click();
  await page.locator('[data-testid="application-header"][data-status="FINAL_REVIEW"]').waitFor();

  // 10. Nayab Tahsildar: AI case summary and approval with explicit confirmation
  await login(page, "officer");
  await openCase(page);
  await runAI(page, "CASE_SUMMARY");
  await shotOf(page.locator(`[aria-labelledby="ai-CASE_SUMMARY"]`), "11-ai-case-summary.png");
  await verifyAllChecks(page);
  await page.getByTestId("cmd-APPROVE").click();
  await page.getByTestId("action-reason").fill("Income evidence matches the declaration. Certificate approved.");
  await page.getByTestId("confirm-approve").click();
  await shot(page, "12-approve.png");
  await page.getByTestId("action-submit").click();
  await page.locator('[data-testid="application-header"][data-status="APPROVED"]').waitFor();
  await settle(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "13-approved.png");
  await shotOf(page.locator("#history"), "14-activity-history.png");

  // 11. Reports and the audit log
  await page.goto(`${BASE}/en/analytics`);
  await shot(page, "15-analytics.png", { fullPage: true });

  // 12. Languages
  await login(page, "clerk", "hi");
  await shot(page, "16-overview-hindi.png");
  await login(page, "clerk", "mr");
  await shot(page, "17-overview-marathi.png");

  // 13. On a phone
  const mobile = await browser.newContext({ ...devices["Pixel 7"] });
  const m = await mobile.newPage();
  await login(m, "clerk", "hi");
  await shot(m, "18-mobile-overview.png");
  await m.goto(`${BASE}/hi/applications?q=Kavita`);
  await settle(m);
  await m.getByTestId("application-card").first().click();
  await m.getByTestId("application-header").waitFor();
  await shot(m, "19-mobile-case.png");

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
