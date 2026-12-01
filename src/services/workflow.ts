import "server-only";
import { db, type Tx } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { Actor } from "@/lib/auth/permissions";
import { STAGE_CHECKS, summariseChecklist } from "@/lib/workflow/checks";
import { computeDeadline } from "@/lib/workflow/deadline";
import { responsibleRole, stageOf, validateTransition, type WorkflowCommand } from "@/lib/workflow/machine";
import { rupeesToPaise } from "@/lib/income";
import type { TransitionInput } from "@/lib/validation/schemas";
import type { Prisma } from "@/generated/prisma/client";
import { ApplicationStatus, CheckResult, DecisionType, Role, Stage, WorkflowAction } from "@/generated/prisma/enums";
import { lockApplication } from "./access";
import { recordEvent } from "./audit";

export interface TransitionOutcome {
  applicationId: string;
  status: ApplicationStatus;
  version: number;
  assignedOfficerId: string | null;
}

/**
 * Picks the officer for the next stage: the active officer of the required role
 * with the fewest open applications (ties → name order). Deterministic and auditable.
 */
export async function pickOfficer(tx: Tx, role: Role): Promise<string | null> {
  const officers = await tx.user.findMany({
    where: { role, isActive: true },
    select: {
      id: true,
      name: true,
      _count: {
        select: { assignedApplications: { where: { status: { notIn: [ApplicationStatus.APPROVED, ApplicationStatus.REJECTED] } } } },
      },
    },
    orderBy: { name: "asc" },
  });
  if (officers.length === 0) return null;
  officers.sort((a, b) => a._count.assignedApplications - b._count.assignedApplications);
  return officers[0]!.id;
}

/** The clerk who last worked on document verification (owner of corrections). */
async function verifyingClerk(tx: Tx, applicationId: string): Promise<string | null> {
  const event = await tx.workflowEvent.findFirst({
    where: {
      applicationId,
      actorRole: Role.CLERK,
      action: {
        in: [
          WorkflowAction.FORWARDED,
          WorkflowAction.RETURNED,
          WorkflowAction.VERIFICATION_STARTED,
          WorkflowAction.RESUBMITTED,
          WorkflowAction.CREATED,
        ],
      },
      actor: { isActive: true },
    },
    orderBy: { createdAt: "desc" },
    select: { actorId: true },
  });
  return event?.actorId ?? null;
}

/** Ensures every checklist row for a stage exists (created lazily as PENDING). */
export async function ensureStageChecks(tx: Tx, applicationId: string, stage: Stage): Promise<void> {
  await tx.verificationCheck.createMany({
    data: STAGE_CHECKS[stage].map((d) => ({ applicationId, stage, checkType: d.type, result: CheckResult.PENDING })),
    skipDuplicates: true,
  });
}

/**
 * Executes a workflow command. Everything happens in ONE transaction:
 *   lock row → verify version → validate rules → update application →
 *   write decision (if final) → append audit event.
 * A stale `expectedVersion` (another officer acted first) yields CONFLICT.
 */
export async function performTransition(actor: Actor, input: TransitionInput, now: Date = new Date()): Promise<TransitionOutcome> {
  return db.$transaction(async (tx) => {
    const app = await lockApplication(tx, input.applicationId);
    if (app.version !== input.expectedVersion) throw new AppError("CONFLICT");

    const stage = stageOf(app.status);
    let checklistComplete = false;
    if (stage) {
      const checks = await tx.verificationCheck.findMany({
        where: { applicationId: app.id, stage },
        select: { checkType: true, result: true },
      });
      checklistComplete = summariseChecklist(stage, checks).complete;
    }

    const validation = validateTransition({
      status: app.status,
      command: input.command,
      role: actor.role,
      isAssignedOfficer: app.assignedOfficerId === actor.id,
      reason: input.reason,
      checklistComplete,
      confirmed: input.confirmed,
    });
    if (!validation.ok) throw new AppError(validation.code);
    const t = validation.transition;

    if (t.to === ApplicationStatus.APPROVED || t.to === ApplicationStatus.REJECTED) {
      const existing = await tx.decision.findUnique({ where: { applicationId: app.id }, select: { id: true } });
      if (existing) throw new AppError("ALREADY_DECIDED");
    }

    // Who owns the application next?
    let nextAssignee: string | null = app.assignedOfficerId;
    const nextRole = responsibleRole(t.to);
    if (t.command === "FORWARD") {
      nextAssignee = nextRole ? await pickOfficer(tx, nextRole) : null;
      if (!nextAssignee) throw new AppError("INVALID_TRANSITION", `No active officer with role ${nextRole}`);
    } else if (t.command === "RETURN") {
      // Corrections are received and recorded by the verifying clerk.
      nextAssignee = (await verifyingClerk(tx, app.id)) ?? (await pickOfficer(tx, Role.CLERK));
    } else if (t.command === "APPROVE" || t.command === "REJECT") {
      nextAssignee = null;
    }

    const data: Prisma.ApplicationUncheckedUpdateManyInput = {
      status: t.to,
      assignedOfficerId: nextAssignee,
      version: { increment: 1 },
      returnedFromStatus: t.command === "RETURN" ? app.status : null,
    };
    const metadata: Record<string, unknown> = { command: t.command };

    if (t.command === "RESUBMIT") {
      const current = await tx.application.findUniqueOrThrow({
        where: { id: app.id },
        select: {
          applicantName: true,
          address: true,
          occupation: true,
          declaredAnnualIncome: true,
          resubmissionCount: true,
          deadlineAt: true,
        },
      });
      const changes: Record<string, { from: string | number; to: string | number }> = {};
      const c = input.corrections ?? {};
      if (c.applicantName && c.applicantName !== current.applicantName) {
        changes.applicantName = { from: current.applicantName, to: c.applicantName };
        data.applicantName = c.applicantName;
      }
      if (c.address && c.address !== current.address) {
        changes.address = { from: current.address, to: c.address };
        data.address = c.address;
      }
      if (c.occupation && c.occupation !== current.occupation) {
        changes.occupation = { from: current.occupation, to: c.occupation };
        data.occupation = c.occupation;
      }
      if (c.declaredAnnualIncome !== undefined) {
        const paise = rupeesToPaise(c.declaredAnnualIncome);
        if (paise !== current.declaredAnnualIncome) {
          changes.declaredAnnualIncome = { from: current.declaredAnnualIncome, to: paise };
          data.declaredAnnualIncome = paise;
        }
      }
      // Assumption (docs/research.md): the corrected application is treated as freshly
      // received, so the 15-day service clock restarts from the resubmission date.
      data.deadlineAt = computeDeadline(now);
      data.resubmissionCount = current.resubmissionCount + 1;
      metadata.corrections = changes;
      metadata.previousDeadline = current.deadlineAt.toISOString();

      // Re-open checks that were not passed; verified checks remain as recorded.
      await tx.verificationCheck.updateMany({
        where: { applicationId: app.id, result: { in: [CheckResult.MISSING, CheckResult.NEEDS_CLARIFICATION] } },
        data: { result: CheckResult.PENDING, verifiedById: null, verifiedAt: null },
      });
    }

    if (t.to === ApplicationStatus.APPROVED || t.to === ApplicationStatus.REJECTED) {
      data.completedAt = now;
    }

    // Optimistic concurrency: the version predicate makes the write fail if anything changed.
    const updated = await tx.application.updateMany({
      where: { id: app.id, version: input.expectedVersion },
      data,
    });
    if (updated.count !== 1) throw new AppError("CONFLICT");

    const nextStage = stageOf(t.to);
    if (nextStage) await ensureStageChecks(tx, app.id, nextStage);

    if (t.to === ApplicationStatus.APPROVED || t.to === ApplicationStatus.REJECTED) {
      const year = now.getFullYear();
      await tx.decision.create({
        data: {
          applicationId: app.id,
          type: t.to === ApplicationStatus.APPROVED ? DecisionType.APPROVED : DecisionType.REJECTED,
          reason: input.reason?.trim() || "Approved after verification at all stages.",
          certificateNumber: t.to === ApplicationStatus.APPROVED ? `DEMO-INC-${year}-${app.id.slice(-8).toUpperCase()}` : null,
          decidedById: actor.id,
          decidedAt: now,
        },
      });
    }

    if (nextAssignee !== app.assignedOfficerId) metadata.assignedTo = nextAssignee;

    await recordEvent(tx, {
      applicationId: app.id,
      actor,
      action: t.event,
      fromStatus: app.status,
      toStatus: t.to,
      remarks: input.reason,
      metadata: metadata as Prisma.InputJsonValue,
    });

    return { applicationId: app.id, status: t.to, version: app.version + 1, assignedOfficerId: nextAssignee };
  });
}

/** Administrator reassignment within the responsible role (never changes status). */
export async function reassignApplication(
  actor: Actor,
  input: { applicationId: string; officerId: string; expectedVersion: number },
): Promise<TransitionOutcome> {
  if (actor.role !== Role.ADMIN) throw new AppError("FORBIDDEN");
  return db.$transaction(async (tx) => {
    const app = await lockApplication(tx, input.applicationId);
    if (app.version !== input.expectedVersion) throw new AppError("CONFLICT");
    const role = responsibleRole(app.status);
    if (!role) throw new AppError("INVALID_TRANSITION");
    const officer = await tx.user.findUnique({ where: { id: input.officerId }, select: { id: true, role: true, isActive: true } });
    if (!officer || !officer.isActive || officer.role !== role) throw new AppError("VALIDATION");
    if (officer.id === app.assignedOfficerId) {
      return { applicationId: app.id, status: app.status, version: app.version, assignedOfficerId: app.assignedOfficerId };
    }
    await tx.application.update({
      where: { id: app.id },
      data: { assignedOfficerId: officer.id, version: { increment: 1 } },
    });
    await recordEvent(tx, {
      applicationId: app.id,
      actor,
      action: WorkflowAction.ASSIGNED,
      fromStatus: app.status,
      toStatus: app.status,
      metadata: { from: app.assignedOfficerId, to: officer.id },
    });
    return { applicationId: app.id, status: app.status, version: app.version + 1, assignedOfficerId: officer.id };
  });
}

export type { WorkflowCommand };
