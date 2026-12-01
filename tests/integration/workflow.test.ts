import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ApplicationStatus, CheckResult, WorkflowAction } from "@/generated/prisma/enums";
import { createApplication, getApplicationDetail, listApplications } from "@/services/applications";
import { assertCanView } from "@/services/access";
import { recordCheck } from "@/services/stage-work";
import { performTransition, reassignApplication } from "@/services/workflow";
import { ListQuerySchema } from "@/lib/validation/schemas";
import { APP_INPUT, appAt, completeStage, createOfficers, resetDb, version, type Officers } from "./helpers";

let o: Officers;

beforeEach(async () => {
  await resetDb();
  o = await createOfficers();
});
afterAll(async () => {
  await db.$disconnect();
});

async function expectCode(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

describe("application intake", () => {
  it("creates a reference number, 15-day deadline, clerk assignment, checklist and audit event", async () => {
    const app = await createApplication(o.clerk, APP_INPUT, new Date("2026-12-01T10:00:00+05:30"));
    expect(app.referenceNumber).toBe("RM-INC-2026-000001");
    expect(app.status).toBe(ApplicationStatus.RECEIVED);
    expect(app.assignedOfficerId).toBe(o.clerk.id);
    expect(app.declaredAnnualIncome).toBe(24_000_000);
    expect(app.deadlineAt.toISOString()).toBe(new Date("2026-12-16T23:59:59.999+05:30").toISOString());
    expect(await db.verificationCheck.count({ where: { applicationId: app.id } })).toBe(7);
    const events = await db.workflowEvent.findMany({ where: { applicationId: app.id } });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ action: WorkflowAction.CREATED, actorId: o.clerk.id, toStatus: ApplicationStatus.RECEIVED });
  });

  it("generates unique sequential reference numbers under concurrency", async () => {
    const apps = await Promise.all(Array.from({ length: 5 }, () => createApplication(o.clerk, APP_INPUT)));
    expect(new Set(apps.map((a) => a.referenceNumber)).size).toBe(5);
  });

  it("does not allow reviewers to register applications", async () => {
    await expectCode(createApplication(o.reviewer, APP_INPUT), "FORBIDDEN");
  });
});

describe("three-stage workflow", () => {
  it("runs the full happy path and records every step", async () => {
    const id = await appAt(o, "FINAL_REVIEW");
    const app = await db.application.findUniqueOrThrow({ where: { id } });
    expect(app.status).toBe(ApplicationStatus.FINAL_REVIEW);
    expect(app.assignedOfficerId).toBe(o.officer.id);

    await completeStage(o.officer, id, "FINAL_REVIEW");
    const out = await performTransition(o.officer, {
      applicationId: id,
      command: "APPROVE",
      expectedVersion: app.version,
      confirmed: true,
      reason: "Verified at all stages.",
    });
    expect(out.status).toBe(ApplicationStatus.APPROVED);

    const decided = await db.application.findUniqueOrThrow({ where: { id }, include: { decision: true } });
    expect(decided.assignedOfficerId).toBeNull();
    expect(decided.completedAt).not.toBeNull();
    expect(decided.decision).toMatchObject({ type: "APPROVED", decidedById: o.officer.id });
    expect(decided.decision?.certificateNumber).toMatch(/^DEMO-INC-/);

    const transitions = await db.workflowEvent.findMany({
      where: { applicationId: id, toStatus: { not: null }, NOT: { action: WorkflowAction.CHECK_RECORDED } },
      orderBy: { createdAt: "asc" },
    });
    expect(transitions.map((e) => [e.action, e.fromStatus, e.toStatus])).toEqual([
      ["CREATED", null, "RECEIVED"],
      ["VERIFICATION_STARTED", "RECEIVED", "DOCUMENT_VERIFICATION"],
      ["FORWARDED", "DOCUMENT_VERIFICATION", "SECONDARY_REVIEW"],
      ["FORWARDED", "SECONDARY_REVIEW", "FINAL_REVIEW"],
      ["APPROVED", "FINAL_REVIEW", "APPROVED"],
    ]);
    expect(await db.workflowEvent.count({ where: { applicationId: id, action: WorkflowAction.CHECK_RECORDED } })).toBe(13);
  });

  it("blocks forwarding until the checklist is complete", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await expectCode(
      performTransition(o.clerk, { applicationId: id, command: "FORWARD", expectedVersion: await version(id) }),
      "CHECKLIST_INCOMPLETE",
    );
    await recordCheck(o.clerk, { applicationId: id, checkType: "INCOME_PROOF", result: CheckResult.MISSING, remarks: "No salary slip" });
    await expectCode(
      performTransition(o.clerk, { applicationId: id, command: "FORWARD", expectedVersion: await version(id) }),
      "CHECKLIST_INCOMPLETE",
    );
  });

  it("requires remarks for problem check results", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await expectCode(
      recordCheck(o.clerk, { applicationId: id, checkType: "INCOME_PROOF", result: CheckResult.NEEDS_CLARIFICATION }),
      "VALIDATION",
    );
    await expectCode(
      recordCheck(o.clerk, { applicationId: id, checkType: "IDENTITY_PROOF", result: CheckResult.NOT_APPLICABLE }),
      "VALIDATION",
    );
  });

  it("rejects an application with a mandatory reason, exactly once", async () => {
    const id = await appAt(o, "FINAL_REVIEW");
    await expectCode(
      performTransition(o.officer, { applicationId: id, command: "REJECT", expectedVersion: await version(id) }),
      "REASON_REQUIRED",
    );
    await performTransition(o.officer, {
      applicationId: id,
      command: "REJECT",
      expectedVersion: await version(id),
      reason: "Income evidence is for a different year.",
    });
    expect((await db.application.findUniqueOrThrow({ where: { id } })).status).toBe(ApplicationStatus.REJECTED);
    // A second decision attempt is impossible.
    await expectCode(
      performTransition(o.officer, { applicationId: id, command: "APPROVE", expectedVersion: await version(id), confirmed: true }),
      "INVALID_TRANSITION",
    );
    expect(await db.decision.count({ where: { applicationId: id } })).toBe(1);
  });

  it("requires explicit human confirmation for approval", async () => {
    const id = await appAt(o, "FINAL_REVIEW");
    await completeStage(o.officer, id, "FINAL_REVIEW");
    await expectCode(
      performTransition(o.officer, { applicationId: id, command: "APPROVE", expectedVersion: await version(id) }),
      "CONFIRMATION_REQUIRED",
    );
  });
});

describe("returns, corrections and resubmission", () => {
  it("returns to the applicant and back to the verifying clerk, then restarts with corrections", async () => {
    const id = await appAt(o, "SECONDARY_REVIEW");
    await recordCheck(o.reviewer, {
      applicationId: id,
      checkType: "INCOME_SOURCES_REVIEWED",
      result: CheckResult.NEEDS_CLARIFICATION,
      remarks: "Explain the second income",
    });
    await expectCode(
      performTransition(o.reviewer, { applicationId: id, command: "RETURN", expectedVersion: await version(id), reason: "short" }),
      "REASON_REQUIRED",
    );
    await performTransition(o.reviewer, {
      applicationId: id,
      command: "RETURN",
      expectedVersion: await version(id),
      reason: "Please explain the additional income in the salary certificate.",
    });

    let app = await db.application.findUniqueOrThrow({ where: { id } });
    expect(app.status).toBe(ApplicationStatus.RETURNED);
    expect(app.returnedFromStatus).toBe(ApplicationStatus.SECONDARY_REVIEW);
    expect(app.assignedOfficerId).toBe(o.clerk.id);

    // Only the clerk can record the corrected resubmission.
    await expectCode(
      performTransition(o.reviewer, {
        applicationId: id,
        command: "RESUBMIT",
        expectedVersion: app.version,
        reason: "Corrected" + "x".repeat(10),
      }),
      "FORBIDDEN_ROLE",
    );
    const before = app.deadlineAt;
    const later = new Date(Date.now() + 2 * 86_400_000);
    await performTransition(
      o.clerk,
      {
        applicationId: id,
        command: "RESUBMIT",
        expectedVersion: app.version,
        reason: "Applicant corrected the declared income.",
        corrections: { declaredAnnualIncome: 276000 },
      },
      later,
    );
    app = await db.application.findUniqueOrThrow({ where: { id } });
    expect(app.status).toBe(ApplicationStatus.DOCUMENT_VERIFICATION);
    expect(app.declaredAnnualIncome).toBe(27_600_000);
    expect(app.resubmissionCount).toBe(1);
    expect(app.deadlineAt.getTime()).toBeGreaterThan(before.getTime());

    const resub = await db.workflowEvent.findFirstOrThrow({ where: { applicationId: id, action: WorkflowAction.RESUBMITTED } });
    expect(resub.metadata).toMatchObject({ corrections: { declaredAnnualIncome: { from: 24_000_000, to: 27_600_000 } } });
    // The reviewer's unresolved check was re-opened; verified checks are retained.
    const reopened = await db.verificationCheck.findFirstOrThrow({ where: { applicationId: id, checkType: "INCOME_SOURCES_REVIEWED" } });
    expect(reopened.result).toBe(CheckResult.PENDING);
    const kept = await db.verificationCheck.findFirstOrThrow({ where: { applicationId: id, checkType: "IDENTITY_PROOF" } });
    expect(kept.result).toBe(CheckResult.VERIFIED);
    // History of the earlier return is preserved.
    expect(await db.workflowEvent.count({ where: { applicationId: id, action: WorkflowAction.RETURNED } })).toBe(1);
  });
});

describe("authorisation", () => {
  it("prevents unauthorised approvals: reviewer, clerk and admin", async () => {
    const id = await appAt(o, "FINAL_REVIEW");
    await completeStage(o.officer, id, "FINAL_REVIEW");
    const v = await version(id);
    for (const actor of [o.reviewer, o.clerk, o.admin]) {
      await expectCode(
        performTransition(actor, { applicationId: id, command: "APPROVE", expectedVersion: v, confirmed: true }),
        "FORBIDDEN_ROLE",
      );
    }
    expect((await db.application.findUniqueOrThrow({ where: { id } })).status).toBe(ApplicationStatus.FINAL_REVIEW);
  });

  it("only lets the assigned officer act", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await expectCode(recordCheck(o.clerk2, { applicationId: id, checkType: "IDENTITY_PROOF", result: CheckResult.VERIFIED }), "FORBIDDEN");
    await expectCode(
      performTransition(o.clerk2, {
        applicationId: id,
        command: "RETURN",
        expectedVersion: await version(id),
        reason: "Not my application at all.",
      }),
      "NOT_ASSIGNED",
    );
  });

  it("hides records outside an officer's scope (no existence leak)", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await expectCode(assertCanView(o.clerk2, id), "NOT_FOUND");
    await expectCode(assertCanView(o.reviewer, id), "NOT_FOUND");
    await expectCode(getApplicationDetail(o.clerk2, id), "NOT_FOUND");
    await expect(assertCanView(o.officer, id)).resolves.toBeTruthy();
    const q = ListQuerySchema.parse({});
    expect((await listApplications(o.clerk2, q)).total).toBe(0);
    expect((await listApplications(o.clerk, q)).total).toBe(1);
  });

  it("lets admins reassign within the same role but not to another role", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await expectCode(
      reassignApplication(o.clerk, { applicationId: id, officerId: o.clerk2.id, expectedVersion: await version(id) }),
      "FORBIDDEN",
    );
    await expectCode(
      reassignApplication(o.admin, { applicationId: id, officerId: o.reviewer.id, expectedVersion: await version(id) }),
      "VALIDATION",
    );
    await reassignApplication(o.admin, { applicationId: id, officerId: o.clerk2.id, expectedVersion: await version(id) });
    const app = await db.application.findUniqueOrThrow({ where: { id } });
    expect(app.assignedOfficerId).toBe(o.clerk2.id);
    expect(app.status).toBe(ApplicationStatus.DOCUMENT_VERIFICATION);
    expect(await db.workflowEvent.count({ where: { applicationId: id, action: WorkflowAction.ASSIGNED } })).toBe(1);
  });
});

describe("concurrency and integrity", () => {
  it("rejects a stale screen (optimistic concurrency)", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    const stale = (await version(id)) - 1;
    await expectCode(
      performTransition(o.clerk, { applicationId: id, command: "RETURN", expectedVersion: stale, reason: "Missing income certificate." }),
      "CONFLICT",
    );
  });

  it("lets exactly one of two simultaneous conflicting actions win", async () => {
    const id = await appAt(o, "DOCUMENT_VERIFICATION");
    await completeStage(o.clerk, id, "DOCUMENT_VERIFICATION");
    const v = await version(id);
    const results = await Promise.allSettled([
      performTransition(o.clerk, { applicationId: id, command: "FORWARD", expectedVersion: v }),
      performTransition(o.clerk, { applicationId: id, command: "RETURN", expectedVersion: v, reason: "Address proof is unclear." }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(AppError);
    expect(["CONFLICT", "INVALID_TRANSITION"]).toContain((rejected.reason as AppError).code);
    expect(
      await db.workflowEvent.count({ where: { applicationId: id, action: { in: [WorkflowAction.FORWARDED, WorkflowAction.RETURNED] } } }),
    ).toBe(1);
  });

  it("keeps the audit trail append-only at the database level", async () => {
    const id = await appAt(o, "RECEIVED");
    const ev = await db.workflowEvent.findFirstOrThrow({ where: { applicationId: id } });
    await expect(db.workflowEvent.update({ where: { id: ev.id }, data: { remarks: "tampered" } })).rejects.toThrow();
    await expect(db.workflowEvent.delete({ where: { id: ev.id } })).rejects.toThrow();
  });

  it("cannot edit a final decision", async () => {
    const id = await appAt(o, "FINAL_REVIEW");
    await performTransition(o.officer, {
      applicationId: id,
      command: "REJECT",
      expectedVersion: await version(id),
      reason: "No valid income evidence for the year.",
    });
    const d = await db.decision.findFirstOrThrow({ where: { applicationId: id } });
    await expect(db.decision.update({ where: { id: d.id }, data: { type: "APPROVED" } })).rejects.toThrow();
  });
});
