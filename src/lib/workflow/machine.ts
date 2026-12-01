/**
 * Income Certificate workflow state machine.
 *
 * Mirrors the department workflow published on the Aaple Sarkar checklist:
 *   Tehsil Clerk → Awwal Karkun → Nayab Tahsildar (designated officer),
 * where each officer may raise a rectification request ("return") to the applicant.
 *
 * This module is pure (no I/O) so the complete rule set can be unit tested and
 * reused by both the server (enforcement) and the UI (showing allowed actions).
 * The UI is never trusted: every transition is re-validated on the server.
 */
import { ApplicationStatus, Role, Stage, WorkflowAction } from "@/generated/prisma/enums";

export const WORKFLOW_COMMANDS = ["START_VERIFICATION", "FORWARD", "RETURN", "RESUBMIT", "APPROVE", "REJECT"] as const;
export type WorkflowCommand = (typeof WORKFLOW_COMMANDS)[number];

export interface TransitionDefinition {
  command: WorkflowCommand;
  from: ApplicationStatus;
  to: ApplicationStatus;
  /** Roles allowed to perform this transition. ADMIN is intentionally never listed. */
  roles: readonly Role[];
  requiresReason: boolean;
  /** The stage checklist must be complete before this transition. */
  requiresCompleteChecklist: boolean;
  /** Explicit human confirmation (approval). */
  requiresConfirmation: boolean;
  event: WorkflowAction;
}

const T = (d: Omit<TransitionDefinition, "requiresConfirmation"> & { requiresConfirmation?: boolean }) =>
  ({ requiresConfirmation: false, ...d }) as TransitionDefinition;

export const TRANSITIONS: readonly TransitionDefinition[] = [
  T({
    command: "START_VERIFICATION",
    from: ApplicationStatus.RECEIVED,
    to: ApplicationStatus.DOCUMENT_VERIFICATION,
    roles: [Role.CLERK],
    requiresReason: false,
    requiresCompleteChecklist: false,
    event: WorkflowAction.VERIFICATION_STARTED,
  }),
  T({
    command: "FORWARD",
    from: ApplicationStatus.DOCUMENT_VERIFICATION,
    to: ApplicationStatus.SECONDARY_REVIEW,
    roles: [Role.CLERK],
    requiresReason: false,
    requiresCompleteChecklist: true,
    event: WorkflowAction.FORWARDED,
  }),
  T({
    command: "RETURN",
    from: ApplicationStatus.DOCUMENT_VERIFICATION,
    to: ApplicationStatus.RETURNED,
    roles: [Role.CLERK],
    requiresReason: true,
    requiresCompleteChecklist: false,
    event: WorkflowAction.RETURNED,
  }),
  T({
    command: "FORWARD",
    from: ApplicationStatus.SECONDARY_REVIEW,
    to: ApplicationStatus.FINAL_REVIEW,
    roles: [Role.REVIEWER],
    requiresReason: false,
    requiresCompleteChecklist: true,
    event: WorkflowAction.FORWARDED,
  }),
  T({
    command: "RETURN",
    from: ApplicationStatus.SECONDARY_REVIEW,
    to: ApplicationStatus.RETURNED,
    roles: [Role.REVIEWER],
    requiresReason: true,
    requiresCompleteChecklist: false,
    event: WorkflowAction.RETURNED,
  }),
  T({
    command: "APPROVE",
    from: ApplicationStatus.FINAL_REVIEW,
    to: ApplicationStatus.APPROVED,
    roles: [Role.APPROVING_OFFICER],
    requiresReason: false,
    requiresCompleteChecklist: true,
    requiresConfirmation: true,
    event: WorkflowAction.APPROVED,
  }),
  T({
    command: "REJECT",
    from: ApplicationStatus.FINAL_REVIEW,
    to: ApplicationStatus.REJECTED,
    roles: [Role.APPROVING_OFFICER],
    requiresReason: true,
    requiresCompleteChecklist: false,
    event: WorkflowAction.REJECTED,
  }),
  T({
    command: "RETURN",
    from: ApplicationStatus.FINAL_REVIEW,
    to: ApplicationStatus.RETURNED,
    roles: [Role.APPROVING_OFFICER],
    requiresReason: true,
    requiresCompleteChecklist: false,
    event: WorkflowAction.RETURNED,
  }),
  // Simulated applicant correction: the clerk records the corrected resubmission
  // received through the portal/counter, and the case restarts at document verification.
  T({
    command: "RESUBMIT",
    from: ApplicationStatus.RETURNED,
    to: ApplicationStatus.DOCUMENT_VERIFICATION,
    roles: [Role.CLERK],
    requiresReason: true,
    requiresCompleteChecklist: false,
    event: WorkflowAction.RESUBMITTED,
  }),
];

export const TERMINAL_STATUSES: readonly ApplicationStatus[] = [ApplicationStatus.APPROVED, ApplicationStatus.REJECTED];

/** Statuses that count against the 15-day service clock (awaiting the office, not the applicant). */
export const ACTIVE_STATUSES: readonly ApplicationStatus[] = [
  ApplicationStatus.RECEIVED,
  ApplicationStatus.DOCUMENT_VERIFICATION,
  ApplicationStatus.SECONDARY_REVIEW,
  ApplicationStatus.FINAL_REVIEW,
];

export const PIPELINE: readonly ApplicationStatus[] = [
  ApplicationStatus.RECEIVED,
  ApplicationStatus.DOCUMENT_VERIFICATION,
  ApplicationStatus.SECONDARY_REVIEW,
  ApplicationStatus.FINAL_REVIEW,
];

export function isTerminal(status: ApplicationStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function isActive(status: ApplicationStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

/** Officer verification stage for a status, or null when no checklist applies. */
export function stageOf(status: ApplicationStatus): Stage | null {
  switch (status) {
    case ApplicationStatus.DOCUMENT_VERIFICATION:
      return Stage.DOCUMENT_VERIFICATION;
    case ApplicationStatus.SECONDARY_REVIEW:
      return Stage.SECONDARY_REVIEW;
    case ApplicationStatus.FINAL_REVIEW:
      return Stage.FINAL_REVIEW;
    default:
      return null;
  }
}

/** Role responsible for the application while it sits in a status. */
export function responsibleRole(status: ApplicationStatus): Role | null {
  switch (status) {
    case ApplicationStatus.RECEIVED:
    case ApplicationStatus.DOCUMENT_VERIFICATION:
    case ApplicationStatus.RETURNED:
      return Role.CLERK;
    case ApplicationStatus.SECONDARY_REVIEW:
      return Role.REVIEWER;
    case ApplicationStatus.FINAL_REVIEW:
      return Role.APPROVING_OFFICER;
    default:
      return null;
  }
}

/** Number of officer stages still to be completed (used for transparent prioritisation). */
export function stagesRemaining(status: ApplicationStatus): number {
  switch (status) {
    case ApplicationStatus.RECEIVED:
    case ApplicationStatus.DOCUMENT_VERIFICATION:
      return 3;
    case ApplicationStatus.SECONDARY_REVIEW:
      return 2;
    case ApplicationStatus.FINAL_REVIEW:
      return 1;
    default:
      return 0;
  }
}

export function findTransition(from: ApplicationStatus, command: WorkflowCommand): TransitionDefinition | undefined {
  return TRANSITIONS.find((t) => t.from === from && t.command === command);
}

/** Commands a role could perform from a status (ignores assignment and checklist guards). */
export function commandsFor(status: ApplicationStatus, role: Role): WorkflowCommand[] {
  return TRANSITIONS.filter((t) => t.from === status && t.roles.includes(role)).map((t) => t.command);
}

export type TransitionErrorCode =
  "INVALID_TRANSITION" | "FORBIDDEN_ROLE" | "NOT_ASSIGNED" | "REASON_REQUIRED" | "CHECKLIST_INCOMPLETE" | "CONFIRMATION_REQUIRED";

export interface TransitionRequest {
  status: ApplicationStatus;
  command: WorkflowCommand;
  role: Role;
  /** Whether the actor is the officer currently assigned to the application. */
  isAssignedOfficer: boolean;
  reason?: string | null;
  checklistComplete: boolean;
  confirmed?: boolean;
}

export type TransitionValidation = { ok: true; transition: TransitionDefinition } | { ok: false; code: TransitionErrorCode };

export const MIN_REASON_LENGTH = 10;

/**
 * Validates a requested transition against every rule. Order matters: structural
 * errors (invalid transition) are reported before authorisation, and authorisation
 * before data completeness, so callers never leak more than necessary.
 */
export function validateTransition(req: TransitionRequest): TransitionValidation {
  const transition = findTransition(req.status, req.command);
  if (!transition) return { ok: false, code: "INVALID_TRANSITION" };
  if (!transition.roles.includes(req.role)) return { ok: false, code: "FORBIDDEN_ROLE" };
  if (!req.isAssignedOfficer) return { ok: false, code: "NOT_ASSIGNED" };
  if (transition.requiresReason && (req.reason ?? "").trim().length < MIN_REASON_LENGTH) {
    return { ok: false, code: "REASON_REQUIRED" };
  }
  if (transition.requiresCompleteChecklist && !req.checklistComplete) {
    return { ok: false, code: "CHECKLIST_INCOMPLETE" };
  }
  if (transition.requiresConfirmation && req.confirmed !== true) {
    return { ok: false, code: "CONFIRMATION_REQUIRED" };
  }
  return { ok: true, transition };
}
