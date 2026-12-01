import { expect, type Page } from "@playwright/test";

export type DemoRole = "clerk" | "clerk2" | "reviewer" | "officer" | "admin";

/** Signs in through the real login form using the demo-account shortcut. */
export async function login(page: Page, role: DemoRole, locale: "hi" | "en" | "mr" = "en") {
  await page.context().clearCookies();
  await page.goto(`/${locale}/login`);
  await page.getByTestId(`demo-${role}`).click();
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/dashboard$`));
}

/** Opens an application by applicant name via the search on "All applications". */
export async function openApplication(page: Page, applicantName: string, locale: "hi" | "en" = "en") {
  await page.goto(`/${locale}/applications?q=${encodeURIComponent(applicantName)}`);
  const row = page.getByTestId("application-row").filter({ hasText: applicantName }).first();
  await row.getByRole("link").first().click();
  await expect(page.getByTestId("application-header")).toBeVisible();
}

export async function expectStatus(page: Page, status: string) {
  await expect(page.getByTestId("application-header")).toHaveAttribute("data-status", status);
}

/** Marks every check of the current stage as verified (one click each). */
export async function verifyAllChecks(page: Page) {
  const rows = page.locator('[data-testid^="check-"][data-result]');
  const count = await rows.count();
  for (let i = 0; i < count; i++) {
    const row = rows.nth(i);
    const testId = (await row.getAttribute("data-testid"))!;
    if ((await row.getAttribute("data-result")) === "VERIFIED") continue;
    const type = testId.replace("check-", "");
    const button = page.getByTestId(`set-${type}-VERIFIED`);
    if (!(await button.isVisible())) continue; // read-only checklist of an earlier stage
    await button.click();
    await expect(page.locator(`[data-testid="check-${type}"]`).first()).toHaveAttribute("data-result", "VERIFIED");
  }
}

export async function runCommand(page: Page, command: string, opts: { reason?: string; confirm?: boolean } = {}) {
  await page.getByTestId(`cmd-${command}`).click();
  if (opts.reason) await page.getByTestId("action-reason").fill(opts.reason);
  if (opts.confirm) await page.getByTestId("confirm-approve").click();
  await page.getByTestId("action-submit").click();
}
