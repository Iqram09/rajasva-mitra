import { describe, expect, it } from "vitest";
import { ApplicationStatus as S, CheckResult, CheckType, Role, Stage } from "@/generated/prisma/enums";
import { canUploadDocuments, canViewApplication, canWorkOnApplication, hasPermission } from "@/lib/auth/permissions";
import { STAGE_CHECKS, isResultAllowed, stageForCheck, summariseChecklist } from "@/lib/workflow/checks";

describe("role permissions", () => {
  it("lets administrators manage users but never decide", () => {
    expect(hasPermission(Role.ADMIN, "users:manage")).toBe(true);
    expect(hasPermission(Role.ADMIN, "ai:request")).toBe(false);
    expect(hasPermission(Role.CLERK, "users:manage")).toBe(false);
  });

  it("scopes record visibility by role", () => {
    const clerk = { id: "c1", role: Role.CLERK };
    const reviewer = { id: "r1", role: Role.REVIEWER };
    const officer = { id: "o1", role: Role.APPROVING_OFFICER };
    const app = { status: S.DOCUMENT_VERIFICATION, assignedOfficerId: "c2", actorHasHandled: false };
    expect(canViewApplication(clerk, app)).toBe(false);
    expect(canViewApplication(clerk, { ...app, assignedOfficerId: "c1" })).toBe(true);
    expect(canViewApplication(clerk, { ...app, actorHasHandled: true })).toBe(true);
    expect(canViewApplication(reviewer, app)).toBe(false);
    expect(canViewApplication(reviewer, { ...app, status: S.FINAL_REVIEW })).toBe(true);
    expect(canViewApplication(officer, app)).toBe(true);
  });

  it("allows stage work only for the assigned officer of the responsible role", () => {
    const clerk = { id: "c1", role: Role.CLERK };
    expect(canWorkOnApplication(clerk, { status: S.DOCUMENT_VERIFICATION, assignedOfficerId: "c1" })).toBe(true);
    expect(canWorkOnApplication(clerk, { status: S.DOCUMENT_VERIFICATION, assignedOfficerId: "c2" })).toBe(false);
    expect(canWorkOnApplication(clerk, { status: S.SECONDARY_REVIEW, assignedOfficerId: "c1" })).toBe(false);
    expect(canWorkOnApplication({ id: "a", role: Role.ADMIN }, { status: S.FINAL_REVIEW, assignedOfficerId: "a" })).toBe(false);
  });

  it("restricts uploads to the assigned clerk before review", () => {
    const clerk = { id: "c1", role: Role.CLERK };
    expect(canUploadDocuments(clerk, { status: S.RETURNED, assignedOfficerId: "c1" })).toBe(true);
    expect(canUploadDocuments(clerk, { status: S.SECONDARY_REVIEW, assignedOfficerId: "c1" })).toBe(false);
    expect(canUploadDocuments(clerk, { status: S.APPROVED, assignedOfficerId: "c1" })).toBe(false);
  });
});

describe("stage checklists", () => {
  it("maps each check to exactly one stage", () => {
    const all = Object.values(STAGE_CHECKS)
      .flat()
      .map((d) => d.type);
    expect(new Set(all).size).toBe(all.length);
    expect(stageForCheck(CheckType.INCOME_CALCULATION_VERIFIED)).toBe(Stage.SECONDARY_REVIEW);
  });

  it("forbids 'not applicable' for mandatory evidence", () => {
    expect(isResultAllowed(CheckType.IDENTITY_PROOF, CheckResult.NOT_APPLICABLE)).toBe(false);
    expect(isResultAllowed(CheckType.FEE_PAYMENT, CheckResult.NOT_APPLICABLE)).toBe(true);
  });

  it("is complete only when every check passes", () => {
    const all = STAGE_CHECKS[Stage.FINAL_REVIEW].map((d) => ({ checkType: d.type, result: CheckResult.VERIFIED }));
    expect(summariseChecklist(Stage.FINAL_REVIEW, all).complete).toBe(true);
    expect(summariseChecklist(Stage.FINAL_REVIEW, all.slice(1)).complete).toBe(false);
    const withProblem = [{ ...all[0]!, result: CheckResult.MISSING }, ...all.slice(1)];
    expect(summariseChecklist(Stage.FINAL_REVIEW, withProblem)).toMatchObject({ complete: false, problems: 1 });
    // A disallowed N/A does not count as passing.
    const na = [{ checkType: CheckType.EVIDENCE_REVIEWED, result: CheckResult.NOT_APPLICABLE }, all[1]!];
    expect(summariseChecklist(Stage.FINAL_REVIEW, na).complete).toBe(false);
  });
});
