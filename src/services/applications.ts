import "server-only";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { canUploadDocuments, canWorkOnApplication, hasPermission, type Actor } from "@/lib/auth/permissions";
import { STAGE_CHECKS, summariseChecklist } from "@/lib/workflow/checks";
import { computeDeadline } from "@/lib/workflow/deadline";
import { ACTIVE_STATUSES, commandsFor, isActive, stageOf, TRANSITIONS } from "@/lib/workflow/machine";
import { comparePriority, computePriority, deadlineWindow, type Priority } from "@/lib/workflow/priority";
import { assessIncome } from "@/lib/income";
import { rupeesToPaise } from "@/lib/income";
import type { CreateApplicationInput, ListQuery } from "@/lib/validation/schemas";
import type { Prisma } from "@/generated/prisma/client";
import { ApplicationStatus, CheckResult, Role, Stage, WorkflowAction } from "@/generated/prisma/enums";
import { accessWhere, assertCanView } from "./access";
import { recordEvent } from "./audit";
import { ensureStageChecks, pickOfficer } from "./workflow";

export const PAGE_SIZE = 15;

const STATUS_VALUES = Object.values(ApplicationStatus) as string[];

function parseStatuses(raw?: string): ApplicationStatus[] | undefined {
  if (!raw) return undefined;
  const list = raw.split(",").filter((s) => STATUS_VALUES.includes(s)) as ApplicationStatus[];
  return list.length ? list : undefined;
}

/** IST calendar date (yyyy-mm-dd) → UTC instant at IST midnight. */
function istDayStart(date: string): Date {
  return new Date(`${date}T00:00:00+05:30`);
}

export function buildListWhere(actor: Actor, q: ListQuery, now: Date, mineOnly = false): Prisma.ApplicationWhereInput {
  const and: Prisma.ApplicationWhereInput[] = [accessWhere(actor)];
  if (mineOnly) {
    and.push({ assignedOfficerId: actor.id, status: { in: [...ACTIVE_STATUSES, ApplicationStatus.RETURNED] } });
  }
  if (q.q) {
    and.push({
      OR: [
        { referenceNumber: { contains: q.q, mode: "insensitive" } },
        { applicantName: { contains: q.q, mode: "insensitive" } },
        { applicantNameLocal: { contains: q.q } },
      ],
    });
  }
  const statuses = parseStatuses(q.status);
  if (statuses) and.push({ status: { in: statuses } });
  if (q.priority) {
    and.push({ status: { in: [...ACTIVE_STATUSES] }, deadlineAt: deadlineWindow(q.priority, now) });
  }
  if (q.assignee === "me") and.push({ assignedOfficerId: actor.id });
  else if (q.assignee === "none") and.push({ assignedOfficerId: null });
  else if (q.assignee) and.push({ assignedOfficerId: q.assignee });
  if (q.locality) and.push({ locality: q.locality });
  if (q.from) and.push({ submittedAt: { gte: istDayStart(q.from) } });
  if (q.to) and.push({ submittedAt: { lt: new Date(istDayStart(q.to).getTime() + 86_400_000) } });
  return { AND: and };
}

function orderBy(q: ListQuery): Prisma.ApplicationOrderByWithRelationInput[] {
  const dir = q.dir;
  switch (q.sort) {
    case "submitted":
      return [{ submittedAt: dir }, { id: "asc" }];
    case "reference":
      return [{ referenceNumber: dir }];
    case "name":
      return [{ applicantName: dir }, { id: "asc" }];
    case "status":
      return [{ status: dir }, { deadlineAt: "asc" }, { id: "asc" }];
    case "deadline":
    default:
      return [{ deadlineAt: dir }, { submittedAt: "asc" }, { id: "asc" }];
  }
}

const listSelect = {
  id: true,
  referenceNumber: true,
  applicantName: true,
  applicantNameLocal: true,
  locality: true,
  submittedAt: true,
  deadlineAt: true,
  status: true,
  version: true,
  resubmissionCount: true,
  assignedOfficer: { select: { id: true, name: true, designation: true } },
} satisfies Prisma.ApplicationSelect;

export type ApplicationRow = Prisma.ApplicationGetPayload<{ select: typeof listSelect }> & { priority: Priority };

export async function listApplications(actor: Actor, q: ListQuery, opts: { mineOnly?: boolean; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const where = buildListWhere(actor, q, now, opts.mineOnly);
  const [total, rows] = await Promise.all([
    db.application.count({ where }),
    db.application.findMany({ where, select: listSelect, orderBy: orderBy(q), skip: (q.page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  const items: ApplicationRow[] = rows.map((r) => ({ ...r, priority: computePriority(r, now) }));
  return { items, total, page: q.page, pageSize: PAGE_SIZE, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Officers available as assignee filter / reassignment targets. */
export async function listOfficers() {
  return db.user.findMany({
    where: { isActive: true, role: { in: [Role.CLERK, Role.REVIEWER, Role.APPROVING_OFFICER] } },
    select: { id: true, name: true, role: true, designation: true },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}

export async function getDashboard(actor: Actor, now: Date = new Date()) {
  const scope = accessWhere(actor);
  const active = { status: { in: [...ACTIVE_STATUSES] } };
  const urgentWindow = deadlineWindow("URGENT", now);

  const openFinding = { result: { in: [CheckResult.NEEDS_CLARIFICATION, CheckResult.MISSING] } };
  const [
    total,
    pending,
    urgent,
    overdue,
    approved,
    rejected,
    returned,
    myActive,
    upcoming,
    awaitingCorrection,
    recent,
    completed,
    byStatus,
    withFindings,
  ] = await Promise.all([
    db.application.count({ where: scope }),
    db.application.count({ where: { AND: [scope, active] } }),
    db.application.count({ where: { AND: [scope, active, { deadlineAt: urgentWindow }] } }),
    db.application.count({ where: { AND: [scope, active, { deadlineAt: { lt: now } }] } }),
    db.application.count({ where: { AND: [scope, { status: ApplicationStatus.APPROVED }] } }),
    db.application.count({ where: { AND: [scope, { status: ApplicationStatus.REJECTED }] } }),
    db.application.count({ where: { AND: [scope, { status: ApplicationStatus.RETURNED }] } }),
    db.application.findMany({ where: { assignedOfficerId: actor.id, ...active }, select: listSelect, take: 200 }),
    db.application.findMany({
      where: { AND: [scope, active, { deadlineAt: { gte: now, lt: new Date(now.getTime() + 7 * 86_400_000) } }] },
      select: listSelect,
      orderBy: { deadlineAt: "asc" },
      take: 6,
    }),
    db.application.findMany({
      where: { AND: [scope, { status: ApplicationStatus.RETURNED }] },
      select: { ...listSelect, returnedFromStatus: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 6,
    }),
    db.workflowEvent.findMany({
      where: { application: scope, action: { notIn: [WorkflowAction.CHECK_RECORDED] } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        action: true,
        createdAt: true,
        fromStatus: true,
        toStatus: true,
        metadata: true,
        actor: { select: { name: true } },
        actorRole: true,
        application: { select: { id: true, referenceNumber: true, applicantName: true } },
      },
    }),
    db.application.findMany({
      where: { AND: [scope, { completedAt: { not: null, gte: new Date(now.getTime() - 30 * 86_400_000) } }] },
      select: { submittedAt: true, completedAt: true },
    }),
    // Read-only additions for the redesigned dashboard: stage pipeline and open verification findings.
    db.application.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
    db.application.findMany({
      where: { AND: [scope, active, { checks: { some: openFinding } }] },
      select: { ...listSelect, _count: { select: { checks: { where: openFinding } } } },
      orderBy: { deadlineAt: "asc" },
      take: 5,
    }),
  ]);

  const queue = myActive.map((r) => ({ ...r, priority: computePriority(r, now) })).sort(comparePriority);
  const attention = queue.filter((r) => r.priority.level === "OVERDUE" || r.priority.level === "URGENT");
  const avgDays =
    completed.length > 0
      ? completed.reduce((s, c) => s + (c.completedAt!.getTime() - c.submittedAt.getTime()) / 86_400_000, 0) / completed.length
      : null;

  return {
    counts: { total, pending, urgent, overdue, approved, rejected, returned },
    queue: queue.slice(0, 8),
    queueTotal: queue.length,
    attention: attention.slice(0, 5),
    upcoming: upcoming.map((r) => ({ ...r, priority: computePriority(r, now) })),
    awaitingCorrection,
    recent,
    last30: { completed: completed.length, avgDays },
    byStatus: Object.fromEntries(byStatus.map((g) => [g.status, g._count._all])) as Partial<Record<ApplicationStatus, number>>,
    findings: withFindings.map(({ _count, ...r }) => ({ ...r, openChecks: _count.checks, priority: computePriority(r, now) })),
  };
}

export async function getApplicationDetail(actor: Actor, id: string, now: Date = new Date()) {
  await assertCanView(actor, id);
  const app = await db.application.findUniqueOrThrow({
    where: { id },
    include: {
      assignedOfficer: { select: { id: true, name: true, designation: true, role: true } },
      createdBy: { select: { id: true, name: true } },
      documents: {
        orderBy: [{ category: "asc" }, { uploadedAt: "asc" }],
        include: { uploadedBy: { select: { name: true } }, verifiedBy: { select: { name: true } } },
      },
      checks: { include: { verifiedBy: { select: { name: true } } } },
      events: {
        orderBy: { createdAt: "asc" },
        include: { actor: { select: { name: true, designation: true } } },
      },
      incomeEntries: {
        where: { removedAt: null },
        orderBy: { createdAt: "asc" },
        include: { createdBy: { select: { name: true } }, document: { select: { title: true } } },
      },
      analyses: {
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { createdBy: { select: { name: true } } },
      },
      decision: { include: { decidedBy: { select: { name: true, designation: true } } } },
    },
  });

  const priority = computePriority(app, now);
  const currentStage = stageOf(app.status);
  const checklists = (Object.keys(STAGE_CHECKS) as Stage[]).map((stage) => {
    const checks = app.checks.filter((c) => c.stage === stage);
    return { stage, checks, summary: summariseChecklist(stage, checks) };
  });
  const income = assessIncome(app.declaredAnnualIncome, app.incomeYear, app.incomeEntries);

  // What the current officer can do, including why a command is blocked (for clear UI hints).
  const isAssigned = app.assignedOfficerId === actor.id;
  const currentChecklist = checklists.find((c) => c.stage === currentStage);
  const commands = commandsFor(app.status, actor.role).map((command) => {
    const t = TRANSITIONS.find((x) => x.from === app.status && x.command === command)!;
    let blockedBy: "NOT_ASSIGNED" | "CHECKLIST_INCOMPLETE" | null = null;
    if (!isAssigned) blockedBy = "NOT_ASSIGNED";
    else if (t.requiresCompleteChecklist && !currentChecklist?.summary.complete) blockedBy = "CHECKLIST_INCOMPLETE";
    return { command, requiresReason: t.requiresReason, requiresConfirmation: t.requiresConfirmation, to: t.to, blockedBy };
  });

  const permissions = {
    canWork: canWorkOnApplication(actor, app),
    canUpload: canUploadDocuments(actor, app),
    canReassign: hasPermission(actor.role, "application:reassign") && (isActive(app.status) || app.status === ApplicationStatus.RETURNED),
    canRequestAI: hasPermission(actor.role, "ai:request") && canWorkOnApplication(actor, app),
  };

  return { app, priority, currentStage, checklists, income, commands, permissions };
}

export type ApplicationDetail = Awaited<ReturnType<typeof getApplicationDetail>>;

async function nextReferenceNumber(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0], year: number): Promise<string> {
  const prefix = `RM-INC-${year}-`;
  const last = await tx.application.findFirst({
    where: { referenceNumber: { startsWith: prefix } },
    orderBy: { referenceNumber: "desc" },
    select: { referenceNumber: true },
  });
  const n = last ? Number(last.referenceNumber.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(6, "0")}`;
}

/** Intake: records a received application (as captured from the portal or counter). */
export async function createApplication(actor: Actor, input: CreateApplicationInput, now: Date = new Date()) {
  if (!hasPermission(actor.role, "application:create")) throw new AppError("FORBIDDEN");
  // Serialise reference number generation with an advisory lock to avoid duplicates.
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(424242)`;
    const referenceNumber = await nextReferenceNumber(tx, now.getFullYear());
    const assignee = actor.role === Role.CLERK ? actor.id : await pickOfficer(tx, Role.CLERK);
    const app = await tx.application.create({
      data: {
        referenceNumber,
        applicantName: input.applicantName,
        applicantNameLocal: input.applicantNameLocal || null,
        guardianName: input.guardianName,
        address: input.address,
        locality: input.locality,
        pincode: input.pincode,
        mobile: input.mobile,
        occupation: input.occupation,
        purpose: input.purpose,
        householdSize: input.householdSize,
        incomeYear: input.incomeYear,
        declaredAnnualIncome: rupeesToPaise(input.declaredAnnualIncome),
        feePaid: true,
        feeReceiptNumber: input.feeReceiptNumber || null,
        status: ApplicationStatus.RECEIVED,
        assignedOfficerId: assignee,
        createdById: actor.id,
        submittedAt: now,
        deadlineAt: computeDeadline(now),
      },
    });
    await recordEvent(tx, {
      applicationId: app.id,
      actor,
      action: WorkflowAction.CREATED,
      toStatus: ApplicationStatus.RECEIVED,
      metadata: { referenceNumber, assignedTo: assignee, deadlineAt: app.deadlineAt.toISOString() },
    });
    await ensureStageChecks(tx, app.id, Stage.DOCUMENT_VERIFICATION);
    return app;
  });
}
