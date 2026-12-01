import "server-only";
import { db } from "@/lib/db";
import { ACTIVE_STATUSES } from "@/lib/workflow/machine";
import { AIStatus, ApplicationStatus, EntryOrigin, WorkflowAction } from "@/generated/prisma/enums";

export interface StageDuration {
  status: string;
  transitions: number;
  avgDays: number | null;
  medianDays: number | null;
}

const STAGE_ORDER: string[] = [...ACTIVE_STATUSES, ApplicationStatus.RETURNED];

/** Ratio helper that never divides by zero. */
export function rate(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

/**
 * Operational metrics computed directly from the database. Every figure here is a
 * real calculation over the (synthetic) demo data — nothing is hard-coded.
 */
export async function getAnalytics(now: Date = new Date()) {
  const active = { status: { in: [...ACTIVE_STATUSES] } };

  const [
    byStatus,
    overdue,
    processing,
    stageDurations,
    lateCompletions,
    returnedApps,
    aiByTask,
    aiApps,
    feedback,
    origins,
    weekly,
    aiVsManual,
    decisions,
    decisionEvents,
    reachedVerification,
  ] = await Promise.all([
    db.application.groupBy({ by: ["status"], _count: { _all: true } }),
    db.application.count({ where: { ...active, deadlineAt: { lt: now } } }),
    db.$queryRaw<{ n: number; avg_days: number | null; median_days: number | null }[]>`
        SELECT COUNT(*)::int AS n,
               AVG(EXTRACT(EPOCH FROM ("completedAt" - "submittedAt")) / 86400)::float AS avg_days,
               (percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM ("completedAt" - "submittedAt")) / 86400))::float AS median_days
        FROM "Application" WHERE "completedAt" IS NOT NULL`,
    // Time spent in each status: from entering it until the next status change.
    db.$queryRaw<{ status: string; n: number; avg_days: number | null; median_days: number | null }[]>`
        WITH changes AS (
          SELECT "applicationId", "toStatus"::text AS status, "createdAt" AS entered,
                 LEAD("createdAt") OVER (PARTITION BY "applicationId" ORDER BY "createdAt") AS left_at
          FROM "WorkflowEvent"
          WHERE "toStatus" IS NOT NULL AND "fromStatus" IS DISTINCT FROM "toStatus"
        )
        SELECT status, COUNT(*)::int AS n,
               AVG(EXTRACT(EPOCH FROM (left_at - entered)) / 86400)::float AS avg_days,
               (percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (left_at - entered)) / 86400))::float AS median_days
        FROM changes WHERE left_at IS NOT NULL
        GROUP BY status`,
    db.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "Application" WHERE "completedAt" > "deadlineAt"`,
    db.workflowEvent.findMany({ where: { action: WorkflowAction.RETURNED }, distinct: ["applicationId"], select: { applicationId: true } }),
    db.aIAnalysis.groupBy({ by: ["task", "status"], _count: { _all: true } }),
    db.aIAnalysis.findMany({ where: { status: AIStatus.SUCCEEDED }, distinct: ["applicationId"], select: { applicationId: true } }),
    db.aIAnalysis.groupBy({ by: ["feedback"], where: { feedback: { not: null } }, _count: { _all: true } }),
    db.incomeEntry.groupBy({ by: ["origin"], where: { removedAt: null }, _count: { _all: true } }),
    db.$queryRaw<{ week: Date; received: number; completed: number }[]>`
        WITH weeks AS (
          SELECT generate_series(date_trunc('week', ${now}::timestamptz) - interval '7 weeks', date_trunc('week', ${now}::timestamptz), interval '1 week') AS week
        )
        SELECT w.week,
               (SELECT COUNT(*)::int FROM "Application" a WHERE a."submittedAt" >= w.week AND a."submittedAt" < w.week + interval '1 week') AS received,
               (SELECT COUNT(*)::int FROM "Application" a WHERE a."completedAt" >= w.week AND a."completedAt" < w.week + interval '1 week') AS completed
        FROM weeks w ORDER BY w.week`,
    // Observational comparison only (not causal): completed cases with vs without AI assistance.
    db.$queryRaw<{ ai_used: boolean; n: number; avg_days: number | null }[]>`
        SELECT EXISTS (SELECT 1 FROM "AIAnalysis" x WHERE x."applicationId" = a."id" AND x."status" = 'SUCCEEDED') AS ai_used,
               COUNT(*)::int AS n,
               AVG(EXTRACT(EPOCH FROM (a."completedAt" - a."submittedAt")) / 86400)::float AS avg_days
        FROM "Application" a WHERE a."completedAt" IS NOT NULL
        GROUP BY 1`,
    db.decision.count(),
    db.workflowEvent.count({ where: { action: { in: [WorkflowAction.APPROVED, WorkflowAction.REJECTED] } } }),
    db.application.count({ where: { status: { not: ApplicationStatus.RECEIVED } } }),
  ]);

  const count = (s: ApplicationStatus) => byStatus.find((b) => b.status === s)?._count._all ?? 0;
  const total = byStatus.reduce((s, b) => s + b._count._all, 0);
  const activeCount = ACTIVE_STATUSES.reduce((s, st) => s + count(st), 0);
  const completedCount = count(ApplicationStatus.APPROVED) + count(ApplicationStatus.REJECTED);

  const aiTotals = { succeeded: 0, failed: 0 };
  const aiTasks: Record<string, { succeeded: number; failed: number }> = {};
  for (const row of aiByTask) {
    aiTasks[row.task] ??= { succeeded: 0, failed: 0 };
    if (row.status === AIStatus.SUCCEEDED) {
      aiTasks[row.task]!.succeeded += row._count._all;
      aiTotals.succeeded += row._count._all;
    } else if (row.status === AIStatus.FAILED) {
      aiTasks[row.task]!.failed += row._count._all;
      aiTotals.failed += row._count._all;
    }
  }
  const aiSuggested = origins.find((o) => o.origin === EntryOrigin.AI_SUGGESTED)?._count._all ?? 0;
  const officerEntered = origins.find((o) => o.origin === EntryOrigin.OFFICER_ENTERED)?._count._all ?? 0;

  return {
    generatedAt: now,
    totals: {
      total,
      active: activeCount,
      approved: count(ApplicationStatus.APPROVED),
      rejected: count(ApplicationStatus.REJECTED),
      returned: count(ApplicationStatus.RETURNED),
      completed: completedCount,
    },
    pendingByStage: ACTIVE_STATUSES.map((s) => ({ status: s, count: count(s) })).concat([
      { status: ApplicationStatus.RETURNED, count: count(ApplicationStatus.RETURNED) },
    ]),
    processing: {
      completed: processing[0]?.n ?? 0,
      avgDays: processing[0]?.avg_days ?? null,
      medianDays: processing[0]?.median_days ?? null,
      completedLateRate: rate(lateCompletions[0]?.n ?? 0, completedCount),
    },
    overdue: { count: overdue, rate: rate(overdue, activeCount) },
    returnedRate: rate(returnedApps.length, reachedVerification),
    stageDurations: stageDurations
      .filter((s) => STAGE_ORDER.includes(s.status))
      .sort((a, b) => STAGE_ORDER.indexOf(a.status) - STAGE_ORDER.indexOf(b.status))
      .map<StageDuration>((s) => ({ status: s.status, transitions: s.n, avgDays: s.avg_days, medianDays: s.median_days })),
    ai: {
      ...aiTotals,
      failureRate: rate(aiTotals.failed, aiTotals.succeeded + aiTotals.failed),
      usageRate: rate(aiApps.length, reachedVerification),
      byTask: aiTasks,
      feedback: feedback.map((f) => ({ feedback: f.feedback!, count: f._count._all })),
      incomeEntryOrigins: { aiSuggested, officerEntered, aiShare: rate(aiSuggested, aiSuggested + officerEntered) },
      comparison: aiVsManual.map((r) => ({ aiUsed: r.ai_used, completed: r.n, avgDays: r.avg_days })),
    },
    traceability: { decisions, decisionEvents, rate: rate(Math.min(decisions, decisionEvents), decisions) },
    weekly: weekly.map((w) => ({ week: w.week.toISOString().slice(0, 10), received: w.received, completed: w.completed })),
  };
}

export type Analytics = Awaited<ReturnType<typeof getAnalytics>>;
