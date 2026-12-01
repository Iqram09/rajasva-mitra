import { describe, expect, it } from "vitest";
import { ApplicationStatus as S } from "@/generated/prisma/enums";
import { SERVICE_TIMELINE_DAYS, computeDeadline, daysRemaining, isOverdue } from "@/lib/workflow/deadline";
import { comparePriority, computePriority, deadlineWindow } from "@/lib/workflow/priority";

const DAY = 86_400_000;

describe("service deadline", () => {
  it("uses the notified 15-day timeline", () => {
    expect(SERVICE_TIMELINE_DAYS).toBe(15);
  });

  it("ends at 23:59:59.999 IST on the 15th calendar day", () => {
    // 1 Dec 2026, 10:00 IST
    const submitted = new Date("2026-12-01T10:00:00+05:30");
    const deadline = computeDeadline(submitted);
    expect(deadline.toISOString()).toBe(new Date("2026-12-16T23:59:59.999+05:30").toISOString());
  });

  it("handles submissions late at night IST (UTC is still the previous day)", () => {
    const submitted = new Date("2026-12-01T23:30:00+05:30"); // 18:00 UTC same day
    expect(computeDeadline(submitted).toISOString()).toBe(new Date("2026-12-16T23:59:59.999+05:30").toISOString());
    const earlyMorning = new Date("2026-12-02T00:30:00+05:30"); // 19:00 UTC on 1 Dec
    expect(computeDeadline(earlyMorning).toISOString()).toBe(new Date("2026-12-17T23:59:59.999+05:30").toISOString());
  });

  it("counts remaining and overdue days", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(daysRemaining(new Date(now.getTime() + 2.2 * DAY), now)).toBe(3);
    expect(daysRemaining(new Date(now.getTime() - 1.5 * DAY), now)).toBe(-2);
    expect(isOverdue(new Date(now.getTime() - 1), now)).toBe(true);
  });
});

describe("transparent prioritisation", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const mk = (status: S, daysLeft: number, ageDays = 5) => ({
    status,
    deadlineAt: new Date(now.getTime() + daysLeft * DAY),
    submittedAt: new Date(now.getTime() - ageDays * DAY),
  });

  it("assigns levels from the deadline only", () => {
    expect(computePriority(mk(S.DOCUMENT_VERIFICATION, -1), now).level).toBe("OVERDUE");
    expect(computePriority(mk(S.DOCUMENT_VERIFICATION, 2), now).level).toBe("URGENT");
    expect(computePriority(mk(S.DOCUMENT_VERIFICATION, 3), now).level).toBe("URGENT");
    expect(computePriority(mk(S.DOCUMENT_VERIFICATION, 6), now).level).toBe("HIGH");
    expect(computePriority(mk(S.DOCUMENT_VERIFICATION, 12), now).level).toBe("NORMAL");
  });

  it("does not prioritise cases waiting for the applicant or closed cases", () => {
    expect(computePriority(mk(S.RETURNED, -3), now).level).toBe("WAITING");
    expect(computePriority(mk(S.APPROVED, -3), now).level).toBe("CLOSED");
  });

  it("explains every priority", () => {
    const p = computePriority(mk(S.SECONDARY_REVIEW, -2), now);
    expect(p.reasons).toEqual([
      { code: "OVERDUE", days: 2 },
      { code: "STAGES_REMAINING", stages: 2 },
    ]);
  });

  it("orders most pressing first, ties first-come-first-served", () => {
    const rows = [
      mk(S.DOCUMENT_VERIFICATION, 10, 5),
      mk(S.DOCUMENT_VERIFICATION, -1, 16),
      mk(S.FINAL_REVIEW, 2, 13),
      mk(S.DOCUMENT_VERIFICATION, 10, 9),
    ].map((r) => ({
      ...r,
      priority: computePriority(r, now),
    }));
    const sorted = [...rows].sort(comparePriority).map((r) => r.priority.level);
    expect(sorted).toEqual(["OVERDUE", "URGENT", "NORMAL", "NORMAL"]);
  });

  it("matches the database filter windows exactly (boundary sweep)", () => {
    for (let h = -48; h <= 24 * 10; h += 1) {
      const deadline = new Date(now.getTime() + h * 3_600_000);
      const level = computePriority({ status: S.DOCUMENT_VERIFICATION, deadlineAt: deadline, submittedAt: now }, now).level;
      const w = deadlineWindow(level as "OVERDUE", now);
      const inWindow = (!w.gte || deadline >= w.gte) && (!w.lt || deadline < w.lt);
      expect(inWindow, `hour ${h} level ${level}`).toBe(true);
    }
  });
});
