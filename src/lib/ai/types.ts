import type { AppLocale } from "@/i18n/routing";
import type { IncomeAssessment } from "@/lib/income";
import type { CaseSummary, DocumentAnalysis, DraftRemarks, IncomeReview } from "./schemas";

/**
 * Only the facts needed for each task are sent to the AI provider. Contact details
 * (mobile number), guardian name and internal IDs are never included.
 */
export interface ApplicationFacts {
  referenceNumber: string;
  applicantName: string;
  address: string;
  locality: string;
  pincode: string;
  occupation: string;
  purpose: string;
  householdSize: number;
  incomeYear: string;
  declaredAnnualIncomeRupees: number;
}

export interface DocumentInput {
  ref: string;
  title: string;
  category: string;
  mimeType: string;
  bytes: Buffer;
}

export interface DocumentAnalysisInput {
  locale: AppLocale;
  application: ApplicationFacts;
  documents: DocumentInput[];
  /** Categories with no current document (computed by the server). */
  missingCategories: string[];
}

export interface IncomeLineFact {
  ref: string;
  source: string;
  description: string;
  period: string;
  amountRupees: number;
  annualRupees: number;
  financialYear: string;
  counted: boolean;
  flags: string[];
  documentTitle: string | null;
}

export interface IncomeReviewInput {
  locale: AppLocale;
  application: ApplicationFacts;
  /** Deterministic result computed in backend code; the AI explains it, never recalculates it. */
  assessment: {
    status: IncomeAssessment["status"];
    declaredAnnualRupees: number;
    supportedAnnualRupees: number;
    differenceRupees: number;
    differencePercent: number | null;
  };
  lines: IncomeLineFact[];
  clerkRemarks: string[];
}

export interface CheckFact {
  stage: string;
  checkType: string;
  result: string;
  remarks: string | null;
}

export interface CaseSummaryInput {
  locale: AppLocale;
  application: ApplicationFacts;
  checks: CheckFact[];
  documents: { ref: string; title: string; category: string; status: string; remarks: string | null }[];
  income: IncomeReviewInput["assessment"];
  returnCount: number;
  latestFindings: string[];
}

export type RemarksPurpose = "RETURN" | "REJECT" | "APPROVE" | "FORWARD";

export interface DraftRemarksInput {
  locale: AppLocale;
  purpose: RemarksPurpose;
  officerNotes: string;
  referenceNumber: string;
  stage: string;
  issues: CheckFact[];
  income: IncomeReviewInput["assessment"] | null;
}

/** Per-call information an engine can report back (e.g. which fallback model answered). */
export interface CallMeta {
  onModel?: (model: string) => void;
}

export interface AIEngine {
  readonly provider: "gemini" | "demo";
  /** The configured (primary) model. */
  readonly model: string;
  analyzeDocuments(input: DocumentAnalysisInput, meta?: CallMeta): Promise<DocumentAnalysis>;
  reviewIncome(input: IncomeReviewInput, meta?: CallMeta): Promise<IncomeReview>;
  summariseCase(input: CaseSummaryInput, meta?: CallMeta): Promise<CaseSummary>;
  draftRemarks(input: DraftRemarksInput, meta?: CallMeta): Promise<DraftRemarks>;
}

export class AIProviderError extends Error {
  constructor(
    public readonly code: "TIMEOUT" | "UNAVAILABLE" | "RATE_LIMITED" | "INVALID_RESPONSE" | "INPUT_TOO_LARGE" | "CONFIG",
    message?: string,
  ) {
    super(message ?? code);
    this.name = "AIProviderError";
  }
}
