/**
 * Deterministic income calculation. All amounts are integer paise.
 *
 * AI never performs this arithmetic: it may only *explain* the result. Officers
 * add income entries (optionally pre-filled from AI extraction) and this module
 * normalises, de-duplicates and compares them with the declared income.
 */
import { IncomePeriod, IncomeSource } from "@/generated/prisma/enums";

export const PAISE_PER_RUPEE = 100;
/** Upper bound for any amount (₹1 crore). Keeps values far below the Int column limit. */
export const MAX_AMOUNT_PAISE = 1_00_00_000 * PAISE_PER_RUPEE;

/** Differences within max(₹5,000, 5% of declared) are treated as within tolerance. */
export const TOLERANCE = { absolutePaise: 5_000 * PAISE_PER_RUPEE, basisPoints: 500 } as const;

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees) || rupees < 0) throw new RangeError("Amount must be a non-negative number");
  return Math.round(rupees * PAISE_PER_RUPEE);
}

export function paiseToRupees(paise: number): number {
  return paise / PAISE_PER_RUPEE;
}

export interface IncomeEntryInput {
  id: string;
  source: IncomeSource;
  description: string;
  period: IncomePeriod;
  amount: number;
  financialYear: string;
  documentId?: string | null;
}

export type LineFlag = "PERIOD_MISMATCH" | "POSSIBLE_DUPLICATE" | "CONFLICTING_AMOUNTS" | "ANNUALISED";

export interface IncomeLine {
  entryId: string;
  source: IncomeSource;
  description: string;
  annualAmount: number;
  counted: boolean;
  flags: LineFlag[];
  /** For duplicates: the entry this one duplicates. */
  duplicateOf?: string;
}

export type IncomeStatus = "NO_EVIDENCE" | "MATCH" | "WITHIN_TOLERANCE" | "DISCREPANCY";

export interface IncomeAssessment {
  declaredAnnual: number;
  supportedAnnual: number;
  /** supported − declared (positive = evidence shows more income than declared). */
  difference: number;
  /** |difference| relative to declared income, in basis points (1% = 100). null if declared is 0. */
  differenceBasisPoints: number | null;
  status: IncomeStatus;
  lines: IncomeLine[];
  needsManualReview: boolean;
}

export function annualise(amount: number, period: IncomePeriod): number {
  return period === IncomePeriod.MONTHLY ? amount * 12 : amount;
}

function normaliseDescription(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function assessIncome(declaredAnnual: number, incomeYear: string, entries: readonly IncomeEntryInput[]): IncomeAssessment {
  const lines: IncomeLine[] = [];

  for (const entry of entries) {
    const flags: LineFlag[] = [];
    const annualAmount = annualise(entry.amount, entry.period);
    if (entry.period === IncomePeriod.MONTHLY) flags.push("ANNUALISED");

    if (entry.financialYear !== incomeYear) {
      flags.push("PERIOD_MISMATCH");
      lines.push({ entryId: entry.id, source: entry.source, description: entry.description, annualAmount, counted: false, flags });
      continue;
    }

    // Same source, same year, same annual amount → the same income evidenced twice
    // (e.g. a salary certificate and a Form 16). Count it once.
    const duplicate = lines.find((l) => l.counted && l.source === entry.source && l.annualAmount === annualAmount);
    if (duplicate) {
      flags.push("POSSIBLE_DUPLICATE");
      lines.push({
        entryId: entry.id,
        source: entry.source,
        description: entry.description,
        annualAmount,
        counted: false,
        flags,
        duplicateOf: duplicate.entryId,
      });
      continue;
    }

    // Same source and same description but different amounts → conflicting evidence
    // for one income stream. Keep the higher figure in the total and flag both.
    const conflicting = lines.find(
      (l) =>
        l.counted &&
        l.source === entry.source &&
        normaliseDescription(l.description) === normaliseDescription(entry.description) &&
        l.annualAmount !== annualAmount,
    );
    if (conflicting) {
      flags.push("CONFLICTING_AMOUNTS");
      if (!conflicting.flags.includes("CONFLICTING_AMOUNTS")) conflicting.flags.push("CONFLICTING_AMOUNTS");
      if (annualAmount > conflicting.annualAmount) {
        conflicting.counted = false;
        lines.push({ entryId: entry.id, source: entry.source, description: entry.description, annualAmount, counted: true, flags });
      } else {
        lines.push({ entryId: entry.id, source: entry.source, description: entry.description, annualAmount, counted: false, flags });
      }
      continue;
    }

    lines.push({ entryId: entry.id, source: entry.source, description: entry.description, annualAmount, counted: true, flags });
  }

  const supportedAnnual = lines.filter((l) => l.counted).reduce((sum, l) => sum + l.annualAmount, 0);
  const counted = lines.filter((l) => l.counted).length;
  const difference = supportedAnnual - declaredAnnual;
  const differenceBasisPoints = declaredAnnual > 0 ? Math.round((Math.abs(difference) * 10_000) / declaredAnnual) : null;

  let status: IncomeStatus;
  if (counted === 0) status = "NO_EVIDENCE";
  else if (difference === 0) status = "MATCH";
  else {
    const allowed = Math.max(TOLERANCE.absolutePaise, Math.round((declaredAnnual * TOLERANCE.basisPoints) / 10_000));
    status = Math.abs(difference) <= allowed ? "WITHIN_TOLERANCE" : "DISCREPANCY";
  }

  const needsManualReview =
    status === "DISCREPANCY" ||
    status === "NO_EVIDENCE" ||
    lines.some((l) => l.flags.some((f) => f === "PERIOD_MISMATCH" || f === "CONFLICTING_AMOUNTS" || f === "POSSIBLE_DUPLICATE"));

  return { declaredAnnual, supportedAnnual, difference, differenceBasisPoints, status, lines, needsManualReview };
}
