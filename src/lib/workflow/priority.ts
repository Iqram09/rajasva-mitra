/**
 * Transparent, deterministic prioritisation.
 *
 * Priority depends ONLY on the service deadline and the workflow state; ties are
 * broken by application age (first-in, first-out). It never uses AI and never uses
 * personal characteristics of the applicant (income, locality, occupation, name…).
 * Each priority carries machine-readable reasons that the UI renders in plain language.
 *
 * Because levels map to exact deadline ranges, the same rules are applied as
 * database filters (see services/applications.ts → priorityWhere).
 */
import { ApplicationStatus } from "@/generated/prisma/enums";
import { daysRemaining, elapsedDays } from "./deadline";
import { isActive, isTerminal, stagesRemaining } from "./machine";

export const PRIORITY_LEVELS = ["OVERDUE", "URGENT", "HIGH", "NORMAL", "WAITING", "CLOSED"] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const PRIORITY_THRESHOLDS = {
  /** At most this many days left → urgent. */
  urgentDays: 3,
  /** At most this many days left → high. */
  highDays: 7,
} as const;

export type PriorityReason =
  | { code: "OVERDUE"; days: number }
  | { code: "DUE_SOON"; days: number }
  | { code: "ON_TRACK"; days: number }
  | { code: "STAGES_REMAINING"; stages: number }
  | { code: "WAITING_FOR_APPLICANT" }
  | { code: "CLOSED" };

export interface PriorityInput {
  status: ApplicationStatus;
  deadlineAt: Date;
  submittedAt: Date;
}

export interface Priority {
  level: PriorityLevel;
  /** Lower score = handle first. */
  score: number;
  daysRemaining: number;
  ageDays: number;
  reasons: PriorityReason[];
}

const LEVEL_RANK: Record<PriorityLevel, number> = {
  OVERDUE: 0,
  URGENT: 1,
  HIGH: 2,
  NORMAL: 3,
  WAITING: 4,
  CLOSED: 5,
};

export function priorityRank(level: PriorityLevel): number {
  return LEVEL_RANK[level];
}

export function computePriority(input: PriorityInput, now: Date): Priority {
  const remaining = daysRemaining(input.deadlineAt, now);
  const ageDays = Math.max(0, Math.floor(elapsedDays(input.submittedAt, now)));
  const msLeft = input.deadlineAt.getTime() - now.getTime();

  if (isTerminal(input.status)) {
    return { level: "CLOSED", score: Number.MAX_SAFE_INTEGER, daysRemaining: remaining, ageDays, reasons: [{ code: "CLOSED" }] };
  }
  if (!isActive(input.status)) {
    // RETURNED: waiting for the applicant's correction; tracked separately.
    return {
      level: "WAITING",
      score: Number.MAX_SAFE_INTEGER - 1,
      daysRemaining: remaining,
      ageDays,
      reasons: [{ code: "WAITING_FOR_APPLICANT" }],
    };
  }

  let level: PriorityLevel;
  const reasons: PriorityReason[] = [];
  if (msLeft < 0) {
    level = "OVERDUE";
    reasons.push({ code: "OVERDUE", days: Math.abs(remaining) });
  } else if (remaining <= PRIORITY_THRESHOLDS.urgentDays) {
    level = "URGENT";
    reasons.push({ code: "DUE_SOON", days: remaining });
  } else if (remaining <= PRIORITY_THRESHOLDS.highDays) {
    level = "HIGH";
    reasons.push({ code: "DUE_SOON", days: remaining });
  } else {
    level = "NORMAL";
    reasons.push({ code: "ON_TRACK", days: remaining });
  }
  reasons.push({ code: "STAGES_REMAINING", stages: stagesRemaining(input.status) });

  // Within a level, earlier deadline first (minutes left), so the score is a total order.
  const score = LEVEL_RANK[level] * 10_000_000 + Math.max(-9_999_999, Math.min(9_999_999, Math.round(msLeft / 60_000)));
  return { level, score, daysRemaining: remaining, ageDays, reasons };
}

/** Deadline window (exclusive upper bound) for a level, relative to `now`. Used for DB filters. */
export function deadlineWindow(level: "OVERDUE" | "URGENT" | "HIGH" | "NORMAL", now: Date): { gte?: Date; lt?: Date } {
  const DAY = 86_400_000;
  const t = now.getTime();
  switch (level) {
    case "OVERDUE":
      return { lt: now };
    case "URGENT":
      return { gte: now, lt: new Date(t + PRIORITY_THRESHOLDS.urgentDays * DAY + 1) };
    case "HIGH":
      return { gte: new Date(t + PRIORITY_THRESHOLDS.urgentDays * DAY + 1), lt: new Date(t + PRIORITY_THRESHOLDS.highDays * DAY + 1) };
    case "NORMAL":
      return { gte: new Date(t + PRIORITY_THRESHOLDS.highDays * DAY + 1) };
  }
}

/** Sort comparator: most pressing first; ties broken by oldest submission (first-in, first-out). */
export function comparePriority(a: { priority: Priority; submittedAt: Date }, b: { priority: Priority; submittedAt: Date }): number {
  if (a.priority.score !== b.priority.score) return a.priority.score - b.priority.score;
  return a.submittedAt.getTime() - b.submittedAt.getTime();
}
