import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { setEngineForTesting } from "@/lib/ai";
import { AIProviderError, type AIEngine } from "@/lib/ai/types";
import { renderDemoDocument } from "@/lib/pdf/demo-documents";
import { AIStatus, ApplicationStatus, WorkflowAction } from "@/generated/prisma/enums";
import { authenticate, LOGIN_LIMITS } from "@/services/auth";
import { runAITask, recordAIFeedback } from "@/services/ai";
import { getAnalytics } from "@/services/analytics";
import { addIncomeEntry, removeIncomeEntry, uploadDocument } from "@/services/stage-work";
import { performTransition } from "@/services/workflow";
import { getApplicationDetail } from "@/services/applications";
import { PASSWORD, appAt, completeStage, createOfficers, resetDb, version, type Officers } from "./helpers";

let o: Officers;

beforeEach(async () => {
  await resetDb();
  o = await createOfficers();
});
afterEach(() => setEngineForTesting(undefined));
afterAll(async () => {
  await db.$disconnect();
});

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

async function pdf(kind: Parameters<typeof renderDemoDocument>[0]["kind"], amount?: number) {
  return renderDemoDocument({
    kind,
    name: "Test Applicant",
    address: "Room 1, Andheri (East) 400069",
    financialYear: "2025-26",
    amount,
    issueDate: "01/11/2026",
    seed: 7,
  });
}

async function withDocuments(id: string) {
  const files = [
    ["IDENTITY_PROOF", "Identity card", await pdf("IDENTITY")],
    ["ADDRESS_PROOF", "Electricity bill", await pdf("ADDRESS")],
    ["INCOME_PROOF", "Salary certificate", await pdf("SALARY", 23000)],
    ["SELF_DECLARATION", "Self-declaration", await pdf("SELF_DECLARATION", 240000)],
  ] as const;
  for (const [category, title, bytes] of files) {
    await uploadDocument(o.clerk, { applicationId: id, category, title, fileName: `${title}.pdf`, bytes });
  }
}

describe("authentication", () => {
  it("accepts valid credentials and records the attempt", async () => {
    const user = await authenticate("clerk@test.example", PASSWORD, "10.0.0.1");
    expect(user.id).toBe(o.clerk.id);
    expect(await db.authAttempt.count({ where: { success: true } })).toBe(1);
  });

  it("gives the same error for a wrong password and an unknown user", async () => {
    await expectCode(authenticate("clerk@test.example", "wrong-password", "10.0.0.1"), "INVALID_CREDENTIALS");
    await expectCode(authenticate("nobody@test.example", PASSWORD, "10.0.0.1"), "INVALID_CREDENTIALS");
  });

  it("rate-limits repeated failures per account", async () => {
    for (let i = 0; i < LOGIN_LIMITS.perIdentifier; i++) {
      await expectCode(authenticate("clerk2@test.example", "bad", `10.0.0.${i}`), "INVALID_CREDENTIALS");
    }
    // Even the correct password is refused while locked.
    await expectCode(authenticate("clerk2@test.example", PASSWORD, "10.0.0.99"), "RATE_LIMITED");
  });

  it("refuses deactivated accounts", async () => {
    await db.user.update({ where: { id: o.clerk2.id }, data: { isActive: false } });
    await expectCode(authenticate("clerk2@test.example", PASSWORD, "10.0.0.1"), "ACCOUNT_DISABLED");
  });

  it("never stores raw IP addresses", async () => {
    await expectCode(authenticate("clerk@test.example", "bad", "203.0.113.9"), "INVALID_CREDENTIALS");
    const attempt = await db.authAttempt.findFirstOrThrow();
    expect(attempt.ipHash).not.toContain("203.0.113.9");
  });
});

describe("documents", () => {
  it("stores a valid PDF privately and records the upload", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    const doc = await uploadDocument(o.clerk, {
      applicationId: id,
      category: "INCOME_PROOF",
      title: "Salary",
      fileName: "../../salary.pdf",
      bytes: await pdf("SALARY", 20000),
    });
    expect(doc.mimeType).toBe("application/pdf");
    expect(doc.fileName).toBe("salary.pdf");
    expect(doc.storageKey).toMatch(/^applications\//);
    expect(await db.workflowEvent.count({ where: { applicationId: id, action: WorkflowAction.DOCUMENT_UPLOADED } })).toBe(1);
  });

  it("rejects disguised and oversized files", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    await expectCode(
      uploadDocument(o.clerk, { applicationId: id, category: "OTHER", title: "x", fileName: "x.pdf", bytes: html }),
      "FILE_TYPE",
    );
    const big = new Uint8Array(5 * 1024 * 1024 + 10);
    big.set(new TextEncoder().encode("%PDF-"));
    await expectCode(
      uploadDocument(o.clerk, { applicationId: id, category: "OTHER", title: "x", fileName: "x.pdf", bytes: big }),
      "FILE_TOO_LARGE",
    );
  });

  it("keeps earlier versions when a corrected document is uploaded", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    const v1 = await uploadDocument(o.clerk, {
      applicationId: id,
      category: "INCOME_PROOF",
      title: "Salary",
      fileName: "a.pdf",
      bytes: await pdf("SALARY", 20000),
    });
    const v2 = await uploadDocument(o.clerk, {
      applicationId: id,
      category: "INCOME_PROOF",
      title: "Salary",
      fileName: "b.pdf",
      bytes: await pdf("SALARY", 21000),
      replacesId: v1.id,
    });
    expect(v2.version).toBe(2);
    expect((await db.document.findUniqueOrThrow({ where: { id: v1.id } })).isCurrent).toBe(false);
  });

  it("does not let reviewers upload", async () => {
    const id = await appAt(o, "SECONDARY_REVIEW");
    await expectCode(
      uploadDocument(o.reviewer, { applicationId: id, category: "OTHER", title: "x", fileName: "x.pdf", bytes: await pdf("IDENTITY") }),
      "FORBIDDEN",
    );
  });
});

describe("AI assistance", () => {
  it("runs stage-specific document analysis (demo engine) and finds the income discrepancy", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await withDocuments(id);
    const r = await runAITask(o.clerk, { applicationId: id, task: "DOCUMENT_ANALYSIS" }, "en");
    expect(r).toMatchObject({ status: AIStatus.SUCCEEDED, cached: false });
    const a = await db.aIAnalysis.findUniqueOrThrow({ where: { id: r.analysisId } });
    expect(a.provider).toBe("demo");
    const findings = (a.result as { data: { findings: { type: string; explanation: string }[] } }).data.findings;
    const income = findings.find((f) => f.type === "INCOME_MISMATCH");
    expect(income?.explanation).toContain("2,76,000");
    expect(income?.explanation).toContain("36,000");
    // The AI never changes the workflow state.
    expect((await db.application.findUniqueOrThrow({ where: { id } })).status).toBe(ApplicationStatus.DOCUMENT_VERIFICATION);
    expect(await db.workflowEvent.count({ where: { applicationId: id, action: WorkflowAction.AI_ANALYSIS_COMPLETED } })).toBe(1);
  });

  it("reuses the cached result while evidence is unchanged", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await withDocuments(id);
    const first = await runAITask(o.clerk, { applicationId: id, task: "DOCUMENT_ANALYSIS" }, "en");
    const second = await runAITask(o.clerk, { applicationId: id, task: "DOCUMENT_ANALYSIS" }, "en");
    expect(second).toMatchObject({ analysisId: first.analysisId, cached: true });
    // New evidence invalidates the cache.
    await uploadDocument(o.clerk, {
      applicationId: id,
      category: "OTHER",
      title: "Extra",
      fileName: "x.pdf",
      bytes: await pdf("IDENTITY"),
    });
    const third = await runAITask(o.clerk, { applicationId: id, task: "DOCUMENT_ANALYSIS" }, "en");
    expect(third.cached).toBe(false);
  });

  it("degrades gracefully when the provider is unavailable — and the workflow continues", async () => {
    const failing: AIEngine = {
      provider: "gemini",
      model: "test-model",
      analyzeDocuments: async () => {
        throw new AIProviderError("UNAVAILABLE");
      },
      reviewIncome: async () => {
        throw new AIProviderError("TIMEOUT");
      },
      summariseCase: async () => {
        throw new AIProviderError("UNAVAILABLE");
      },
      draftRemarks: async () => {
        throw new AIProviderError("UNAVAILABLE");
      },
    };
    setEngineForTesting(failing);
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await withDocuments(id);
    const r = await runAITask(o.clerk, { applicationId: id, task: "DOCUMENT_ANALYSIS" }, "en");
    expect(r).toMatchObject({ status: AIStatus.FAILED, errorCode: "UNAVAILABLE" });
    expect(await db.workflowEvent.count({ where: { applicationId: id, action: WorkflowAction.AI_ANALYSIS_FAILED } })).toBe(1);

    await completeStage(o.clerk, id, "DOCUMENT_VERIFICATION");
    const moved = await performTransition(o.clerk, { applicationId: id, command: "FORWARD", expectedVersion: await version(id) });
    expect(moved.status).toBe(ApplicationStatus.SECONDARY_REVIEW);
  });

  it("is unavailable when AI is disabled, without blocking work", async () => {
    setEngineForTesting(null);
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await expectCode(runAITask(o.clerk, { applicationId: id, task: "DOCUMENT_ANALYSIS" }, "en"), "AI_DISABLED");
  });

  it("only serves the assigned officer and the tasks of the current stage", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await expectCode(runAITask(o.clerk2, { applicationId: id, task: "DOCUMENT_ANALYSIS" }, "en"), "FORBIDDEN");
    await expectCode(runAITask(o.admin, { applicationId: id, task: "DOCUMENT_ANALYSIS" }, "en"), "FORBIDDEN");
    await expectCode(runAITask(o.clerk, { applicationId: id, task: "CASE_SUMMARY" }, "en"), "INVALID_TRANSITION");
  });

  it("explains (but never computes) the income difference at secondary review", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await withDocuments(id);
    await addIncomeEntry(o.clerk, {
      applicationId: id,
      source: "SALARY",
      description: "Employer",
      period: "MONTHLY",
      amountRupees: 23000,
      financialYear: "2025-26",
    });
    await completeStage(o.clerk, id, "DOCUMENT_VERIFICATION");
    await performTransition(o.clerk, { applicationId: id, command: "FORWARD", expectedVersion: await version(id) });
    const r = await runAITask(o.reviewer, { applicationId: id, task: "INCOME_REVIEW" }, "en");
    const a = await db.aIAnalysis.findUniqueOrThrow({ where: { id: r.analysisId } });
    const stored = a.result as { computed: { supportedAnnual: number; difference: number; status: string } };
    expect(stored.computed).toMatchObject({ supportedAnnual: 27_600_000, difference: 3_600_000, status: "DISCREPANCY" });
    await recordAIFeedback(o.reviewer, { analysisId: r.analysisId, feedback: "HELPFUL" });
    expect((await db.aIAnalysis.findUniqueOrThrow({ where: { id: r.analysisId } })).feedback).toBe("HELPFUL");
  });

  it("drafts editable remarks and stores no decision", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    const r = await runAITask(o.clerk, { applicationId: id, task: "DRAFT_REMARKS", purpose: "RETURN", notes: "Salary slip missing" }, "en");
    expect(r.draft).toContain("Salary slip missing");
    expect(await db.decision.count()).toBe(0);
  });

  it("rate-limits AI requests per officer", async () => {
    process.env.AI_RATE_LIMIT_PER_MINUTE = "100";
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await db.aIAnalysis.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({
        applicationId: id,
        stage: "DOCUMENT_VERIFICATION" as const,
        task: "DRAFT_REMARKS" as const,
        provider: "demo",
        model: "m",
        inputFingerprint: `f${i}`,
        inputDocumentVersions: [],
        status: "SUCCEEDED" as const,
        createdById: o.clerk.id,
      })),
    });
    await expectCode(runAITask(o.clerk, { applicationId: id, task: "DRAFT_REMARKS", purpose: "RETURN" }, "en"), "RATE_LIMITED");
  });
});

describe("income ledger", () => {
  it("adds and soft-removes entries with an audit trail", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    const e = await addIncomeEntry(o.clerk, {
      applicationId: id,
      source: "PENSION",
      description: "Pension",
      period: "MONTHLY",
      amountRupees: 9000,
      financialYear: "2025-26",
    });
    let detail = await getApplicationDetail(o.clerk, id);
    expect(detail.income.supportedAnnual).toBe(10_800_000);
    await removeIncomeEntry(o.clerk, e.id);
    detail = await getApplicationDetail(o.clerk, id);
    expect(detail.income.status).toBe("NO_EVIDENCE");
    expect(await db.incomeEntry.count({ where: { id: e.id } })).toBe(1); // retained, marked removed
    expect(await db.workflowEvent.count({ where: { applicationId: id, action: WorkflowAction.INCOME_ENTRY_REMOVED } })).toBe(1);
  });
});

describe("analytics", () => {
  it("calculates metrics from real records", async () => {
    const a = await appAt(o, "FINAL_REVIEW");
    await completeStage(o.officer, a, "FINAL_REVIEW");
    await performTransition(o.officer, { applicationId: a, command: "APPROVE", expectedVersion: await version(a), confirmed: true });
    const b = await appAt(o, "FINAL_REVIEW");
    await performTransition(o.officer, {
      applicationId: b,
      command: "RETURN",
      expectedVersion: await version(b),
      reason: "Need a recent address proof.",
    });
    await appAt(o, "DOCUMENT_VERIFICATION");

    const m = await getAnalytics();
    expect(m.totals).toMatchObject({ total: 3, approved: 1, returned: 1, active: 1, completed: 1 });
    expect(m.returnedRate).toBeCloseTo(1 / 3);
    expect(m.processing.completed).toBe(1);
    expect(m.traceability).toMatchObject({ decisions: 1, decisionEvents: 1, rate: 1 });
    expect(m.stageDurations.map((s) => s.status)).toEqual(["RECEIVED", "DOCUMENT_VERIFICATION", "SECONDARY_REVIEW", "FINAL_REVIEW"]);
    expect(m.weekly).toHaveLength(8);
  });
});
