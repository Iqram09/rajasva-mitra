import { describe, expect, it } from "vitest";
import { ApplicationStatus as S, Role } from "@/generated/prisma/enums";
import {
  TRANSITIONS,
  commandsFor,
  findTransition,
  isTerminal,
  responsibleRole,
  stageOf,
  validateTransition,
  type TransitionRequest,
} from "@/lib/workflow/machine";

const base: TransitionRequest = {
  status: S.DOCUMENT_VERIFICATION,
  command: "FORWARD",
  role: Role.CLERK,
  isAssignedOfficer: true,
  checklistComplete: true,
};

describe("workflow state machine", () => {
  it("follows the published order Clerk → Awwal Karkun → Nayab Tahsildar", () => {
    expect(findTransition(S.RECEIVED, "START_VERIFICATION")?.to).toBe(S.DOCUMENT_VERIFICATION);
    expect(findTransition(S.DOCUMENT_VERIFICATION, "FORWARD")?.to).toBe(S.SECONDARY_REVIEW);
    expect(findTransition(S.SECONDARY_REVIEW, "FORWARD")?.to).toBe(S.FINAL_REVIEW);
    expect(findTransition(S.FINAL_REVIEW, "APPROVE")?.to).toBe(S.APPROVED);
    expect(findTransition(S.FINAL_REVIEW, "REJECT")?.to).toBe(S.REJECTED);
  });

  it("allows a rectification request (return) from every officer stage", () => {
    for (const from of [S.DOCUMENT_VERIFICATION, S.SECONDARY_REVIEW, S.FINAL_REVIEW]) {
      expect(findTransition(from, "RETURN")?.to).toBe(S.RETURNED);
    }
  });

  it("re-enters document verification after a corrected resubmission (no dead end)", () => {
    expect(findTransition(S.RETURNED, "RESUBMIT")?.to).toBe(S.DOCUMENT_VERIFICATION);
  });

  it("never allows stage skipping", () => {
    expect(findTransition(S.RECEIVED, "FORWARD")).toBeUndefined();
    expect(findTransition(S.DOCUMENT_VERIFICATION, "APPROVE")).toBeUndefined();
    expect(findTransition(S.SECONDARY_REVIEW, "APPROVE")).toBeUndefined();
    expect(findTransition(S.RETURNED, "FORWARD")).toBeUndefined();
  });

  it("treats approved and rejected as final — no transition leaves them", () => {
    expect(isTerminal(S.APPROVED)).toBe(true);
    expect(isTerminal(S.REJECTED)).toBe(true);
    expect(TRANSITIONS.filter((t) => t.from === S.APPROVED || t.from === S.REJECTED)).toHaveLength(0);
  });

  it("never grants a workflow decision to administrators", () => {
    for (const status of Object.values(S)) expect(commandsFor(status, Role.ADMIN)).toEqual([]);
  });

  it("only the Nayab Tahsildar can approve or reject", () => {
    const deciders = TRANSITIONS.filter((t) => t.command === "APPROVE" || t.command === "REJECT").flatMap((t) => t.roles);
    expect(new Set(deciders)).toEqual(new Set([Role.APPROVING_OFFICER]));
  });

  it("requires reasons for returns, rejections and resubmissions", () => {
    for (const t of TRANSITIONS) {
      if (["RETURN", "REJECT", "RESUBMIT"].includes(t.command)) expect(t.requiresReason).toBe(true);
    }
  });

  it("requires explicit confirmation for approval", () => {
    expect(findTransition(S.FINAL_REVIEW, "APPROVE")?.requiresConfirmation).toBe(true);
  });

  describe("validateTransition", () => {
    it("accepts a valid request", () => {
      expect(validateTransition(base)).toMatchObject({ ok: true });
    });
    it("rejects invalid transitions first", () => {
      expect(validateTransition({ ...base, status: S.APPROVED })).toEqual({ ok: false, code: "INVALID_TRANSITION" });
    });
    it("rejects the wrong role", () => {
      expect(validateTransition({ ...base, role: Role.REVIEWER })).toEqual({ ok: false, code: "FORBIDDEN_ROLE" });
      expect(validateTransition({ ...base, status: S.FINAL_REVIEW, command: "APPROVE", role: Role.ADMIN, confirmed: true })).toEqual({
        ok: false,
        code: "FORBIDDEN_ROLE",
      });
    });
    it("rejects officers who are not assigned", () => {
      expect(validateTransition({ ...base, isAssignedOfficer: false })).toEqual({ ok: false, code: "NOT_ASSIGNED" });
    });
    it("requires a meaningful reason", () => {
      const ret = { ...base, command: "RETURN" as const };
      expect(validateTransition({ ...ret, reason: "" })).toEqual({ ok: false, code: "REASON_REQUIRED" });
      expect(validateTransition({ ...ret, reason: "   short  " })).toEqual({ ok: false, code: "REASON_REQUIRED" });
      expect(validateTransition({ ...ret, reason: "Income proof is missing." })).toMatchObject({ ok: true });
    });
    it("requires a complete checklist to forward or approve", () => {
      expect(validateTransition({ ...base, checklistComplete: false })).toEqual({ ok: false, code: "CHECKLIST_INCOMPLETE" });
      // Returning does not need a complete checklist.
      expect(validateTransition({ ...base, command: "RETURN", reason: "Missing income proof", checklistComplete: false })).toMatchObject({
        ok: true,
      });
    });
    it("requires explicit confirmation to approve", () => {
      const approve = { ...base, status: S.FINAL_REVIEW, command: "APPROVE" as const, role: Role.APPROVING_OFFICER };
      expect(validateTransition(approve)).toEqual({ ok: false, code: "CONFIRMATION_REQUIRED" });
      expect(validateTransition({ ...approve, confirmed: true })).toMatchObject({ ok: true });
    });
  });

  it("maps statuses to stages and responsible roles", () => {
    expect(stageOf(S.RECEIVED)).toBeNull();
    expect(stageOf(S.SECONDARY_REVIEW)).toBe("SECONDARY_REVIEW");
    expect(responsibleRole(S.RETURNED)).toBe(Role.CLERK);
    expect(responsibleRole(S.FINAL_REVIEW)).toBe(Role.APPROVING_OFFICER);
    expect(responsibleRole(S.APPROVED)).toBeNull();
  });
});
