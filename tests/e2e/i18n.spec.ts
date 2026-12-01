import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("10. defaults to Hindi and switches between Hindi, English and Marathi", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/");
  await expect(page).toHaveURL(/\/hi\/login$/);
  await expect(page.getByRole("heading", { name: "अधिकारी लॉगिन" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");

  await login(page, "clerk", "hi");
  await expect(page.getByRole("navigation").getByText("डैशबोर्ड").first()).toBeVisible();
  await expect(page.getByText("कुल आवेदन")).toBeVisible();

  await page.getByTestId("lang-en").first().click();
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await expect(page.getByText("Total applications")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  await page.getByTestId("lang-mr").first().click();
  await expect(page).toHaveURL(/\/mr\/dashboard$/);
  await expect(page.getByText("एकूण अर्ज")).toBeVisible();

  // The preference persists on the next visit.
  await page.goto("/");
  await expect(page).toHaveURL(/\/mr\//);
});
