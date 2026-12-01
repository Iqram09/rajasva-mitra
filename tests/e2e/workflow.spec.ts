import { expect, test } from "@playwright/test";
import { expectStatus, login, openApplication, runCommand, verifyAllChecks } from "./helpers";

/**
 * Scenarios 1–6: one application (Vijay More, seeded in document verification)
 * travels the full three-stage workflow through the real UI.
 */
test.describe.serial("complete income certificate workflow", () => {
  const applicant = "Vijay More";

  test("1. clerk logs in and verifies the application", async ({ page }) => {
    await login(page, "clerk");
    await openApplication(page, applicant);
    await expectStatus(page, "DOCUMENT_VERIFICATION");
    await expect(page.getByTestId("cmd-FORWARD")).toBeDisabled();
    await verifyAllChecks(page);
    await expect(page.getByTestId("checklist-progress")).toHaveText("7 of 7 complete");
    await expect(page.getByTestId("cmd-FORWARD")).toBeEnabled();
  });

  test("2. clerk requests AI document analysis (clearly labelled demo mode)", async ({ page }) => {
    await login(page, "clerk");
    await openApplication(page, applicant);
    await expect(page.getByTestId("ai-demo-notice")).toBeVisible();
    await page.getByTestId("run-DOCUMENT_ANALYSIS").click();
    const result = page.getByTestId("ai-result-DOCUMENT_ANALYSIS");
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute("data-provider", "demo");
    await expect(result).toContainText("Demo mode");
    await expect(page.getByText("AI-generated findings are for assistance only.").first()).toBeVisible();
    // The analysis did not change the workflow state.
    await expectStatus(page, "DOCUMENT_VERIFICATION");
  });

  test("3. clerk forwards to the Awwal Karkun", async ({ page }) => {
    await login(page, "clerk");
    await openApplication(page, applicant);
    await runCommand(page, "FORWARD", { reason: "All documents verified against originals." });
    await expectStatus(page, "SECONDARY_REVIEW");
    await expect(page.getByTestId("application-header")).toContainText("Sunita Deshmukh");
  });

  test("4. reviewer completes the secondary review and forwards", async ({ page }) => {
    await login(page, "reviewer");
    await page.goto("/en/tasks");
    await expect(page.getByText(applicant).first()).toBeVisible();
    await openApplication(page, applicant);
    await page.getByTestId("add-income").click();
    await page.getByLabel("Description (earner and payer)").fill("Vijay More — Shield Security Services");
    await page.getByLabel("Period").selectOption("MONTHLY");
    await page.getByLabel("Amount (₹)").fill("16500");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByTestId("income-status")).toContainText("Matches declared income");
    await page.getByTestId("run-INCOME_REVIEW").click();
    await expect(page.getByTestId("ai-result-INCOME_REVIEW")).toBeVisible();
    await verifyAllChecks(page);
    await runCommand(page, "FORWARD");
    await expectStatus(page, "FINAL_REVIEW");
  });

  test("5. approving officer approves with explicit confirmation", async ({ page }) => {
    await login(page, "officer");
    await openApplication(page, applicant);
    await page.getByTestId("run-CASE_SUMMARY").click();
    await expect(page.getByTestId("ai-result-CASE_SUMMARY")).toBeVisible();
    await verifyAllChecks(page);
    await page.getByTestId("cmd-APPROVE").click();
    // Approval cannot be submitted without the human confirmation.
    await expect(page.getByTestId("action-submit")).toBeDisabled();
    await page.getByTestId("confirm-approve").click();
    await page.getByTestId("action-submit").click();
    await expectStatus(page, "APPROVED");
    await expect(page.getByTestId("decision")).toContainText("Anil Kulkarni");
  });

  test("6. the complete workflow history is displayed", async ({ page }) => {
    await login(page, "officer");
    await openApplication(page, applicant);
    const timeline = page.getByTestId("timeline");
    for (const action of [
      "CREATED",
      "VERIFICATION_STARTED",
      "CHECK_RECORDED",
      "AI_ANALYSIS_COMPLETED",
      "FORWARDED",
      "INCOME_ENTRY_ADDED",
      "APPROVED",
    ]) {
      await expect(timeline.locator(`[data-action="${action}"]`).first()).toBeVisible();
    }
    await expect(timeline).toContainText("All documents verified against originals.");
    await expect(page.getByTestId("workflow-stepper").locator('[data-state="done"]')).toHaveCount(4);
  });
});

test.describe("returns and corrections", () => {
  test("7. an incomplete application is returned with a mandatory reason", async ({ page }) => {
    await login(page, "clerk");
    await openApplication(page, "Anjali Gupta"); // seeded without income evidence
    await runCommand(page, "START_VERIFICATION");
    await expectStatus(page, "DOCUMENT_VERIFICATION");
    await page.getByTestId("set-INCOME_PROOF-MISSING").click();
    await page.getByTestId("remarks-INCOME_PROOF").fill("No income document attached.");
    await page.getByTestId("save-INCOME_PROOF").click();
    await expect(page.getByTestId("check-INCOME_PROOF")).toHaveAttribute("data-result", "MISSING");

    await page.getByTestId("cmd-RETURN").click();
    await page.getByTestId("action-reason").fill("short");
    await expect(page.getByTestId("action-submit")).toBeDisabled();
    await page.getByTestId("action-reason").fill("Please submit a salary certificate or other proof of income for 2025-26.");
    await page.getByTestId("action-submit").click();
    await expectStatus(page, "RETURNED");
    await expect(page.getByRole("status").filter({ hasText: "Returned for correction" })).toBeVisible();
  });

  test("8. a returned application is corrected and resubmitted", async ({ page }) => {
    await login(page, "clerk");
    await openApplication(page, "Dinesh Rane"); // seeded as returned
    await expectStatus(page, "RETURNED");
    await page.getByTestId("cmd-RESUBMIT").click();
    await page.getByLabel(/Corrected declared annual income/).fill("172000");
    await page.getByTestId("action-reason").fill("Applicant submitted a fishing income statement and corrected income.");
    await page.getByTestId("action-submit").click();
    await expectStatus(page, "DOCUMENT_VERIFICATION");
    await expect(page.getByTestId("timeline").locator('[data-action="RESUBMITTED"]')).toContainText("Declared annual income");
    await expect(page.getByTestId("timeline").locator('[data-action="RETURNED"]')).toBeVisible();
  });
});

test.describe("authorisation", () => {
  test("9. non-approving users cannot approve", async ({ page }) => {
    // Awwal Karkun can see a case in final review but has no decision controls.
    await login(page, "reviewer");
    await openApplication(page, "Pooja Salunkhe");
    await expectStatus(page, "FINAL_REVIEW");
    await expect(page.getByTestId("cmd-APPROVE")).toHaveCount(0);
    await expect(page.getByText("No actions available for you at this stage.")).toBeVisible();

    // The administrator also has no approval authority.
    await login(page, "admin");
    await openApplication(page, "Pooja Salunkhe");
    await expect(page.getByTestId("cmd-APPROVE")).toHaveCount(0);

    // A clerk cannot even open a case outside their scope.
    await login(page, "clerk2");
    const id = new URL(page.url()).pathname; // dashboard
    expect(id).toContain("/dashboard");
    await page.goto("/en/applications?q=Pooja%20Salunkhe");
    await expect(page.getByText("No applications match these filters.")).toBeVisible();
  });

  test("protected pages redirect to login without a session", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/en/analytics");
    await expect(page).toHaveURL(/\/en\/login$/);
  });
});

test.describe("resilience", () => {
  test("12. the application stays usable when AI is unavailable", async ({ page }) => {
    await login(page, "clerk");
    await openApplication(page, "Ganesh Chavan"); // seeded with a failed AI request
    await expect(page.getByTestId("ai-result-DOCUMENT_ANALYSIS")).toContainText("could not complete this request (UNAVAILABLE)");
    await verifyAllChecks(page);
    await runCommand(page, "FORWARD");
    await expectStatus(page, "SECONDARY_REVIEW");
  });
});
