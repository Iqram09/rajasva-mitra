import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("11. core workflow works on a phone without horizontal scrolling", async ({ page }) => {
  await login(page, "clerk");
  // Navigation is in a slide-out menu on small screens.
  await page.getByTestId("mobile-menu").click();
  await page.getByRole("link", { name: "My tasks" }).click();
  await expect(page).toHaveURL(/\/en\/tasks$/);

  const card = page.getByTestId("application-card").filter({ hasText: "Kavita Shinde" });
  await card.click();
  await expect(page.getByTestId("application-header")).toBeVisible();

  // Section shortcuts and a reachable action panel.
  await expect(page.getByRole("link", { name: "Documents" })).toBeVisible();
  await expect(page.getByTestId("action-panel")).toBeVisible();

  // Record a check with a touch-sized control.
  const button = page.getByTestId("set-IDENTITY_PROOF-VERIFIED");
  const box = await button.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(36);
  if ((await page.getByTestId("check-IDENTITY_PROOF").getAttribute("data-result")) !== "VERIFIED") {
    await button.click();
    await expect(page.getByTestId("check-IDENTITY_PROOF")).toHaveAttribute("data-result", "VERIFIED");
  }

  // Open a document preview.
  await page.getByTestId("preview-doc").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
