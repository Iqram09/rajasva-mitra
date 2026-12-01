/**
 * Service deadline handling.
 *
 * The notified timeline for the Income Certificate is 15 days (Aaple Sarkar
 * service listing and checklist). The source does not specify calendar vs working
 * days; this prototype assumes calendar days ending at 23:59:59 IST on day 15.
 * See docs/research.md for the assumption register.
 */
export const SERVICE_TIMELINE_DAYS = 15;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Deadline = end of the IST calendar day that is `days` days after submission. */
export function computeDeadline(submittedAt: Date, days: number = SERVICE_TIMELINE_DAYS): Date {
  // Shift into IST "wall clock", find the start of that IST day, add days, end of day.
  const istWall = new Date(submittedAt.getTime() + IST_OFFSET_MS);
  const istDayStartUtcMs = Date.UTC(istWall.getUTCFullYear(), istWall.getUTCMonth(), istWall.getUTCDate());
  const endOfTargetDayIstWall = istDayStartUtcMs + (days + 1) * DAY_MS - 1;
  return new Date(endOfTargetDayIstWall - IST_OFFSET_MS);
}

/** Whole days remaining (ceil). Negative values mean days overdue. */
export function daysRemaining(deadlineAt: Date, now: Date): number {
  const diff = deadlineAt.getTime() - now.getTime();
  return diff >= 0 ? Math.ceil(diff / DAY_MS) : -Math.ceil(-diff / DAY_MS);
}

export function isOverdue(deadlineAt: Date, now: Date): boolean {
  return now.getTime() > deadlineAt.getTime();
}

/** Elapsed time between two instants in fractional days. */
export function elapsedDays(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / DAY_MS;
}
