/**
 * Stage checklists. Each officer records a result for every check of their stage
 * before the application can move forward. Derived from the published department
 * workflow ("verification of application form, attachments and payment") plus the
 * document checklist (identity, address, income evidence, self-declaration).
 */
import { CheckResult, CheckType, DocumentCategory, Stage } from "@/generated/prisma/enums";

export interface CheckDefinition {
  type: CheckType;
  /** Officers may mark this check "not applicable". */
  allowNotApplicable: boolean;
  /** Document category the check normally relates to (for linking evidence). */
  documentCategory?: DocumentCategory;
}

export const STAGE_CHECKS: Record<Stage, readonly CheckDefinition[]> = {
  [Stage.DOCUMENT_VERIFICATION]: [
    { type: CheckType.IDENTITY_PROOF, allowNotApplicable: false, documentCategory: DocumentCategory.IDENTITY_PROOF },
    { type: CheckType.ADDRESS_PROOF, allowNotApplicable: false, documentCategory: DocumentCategory.ADDRESS_PROOF },
    { type: CheckType.INCOME_PROOF, allowNotApplicable: false, documentCategory: DocumentCategory.INCOME_PROOF },
    { type: CheckType.SELF_DECLARATION, allowNotApplicable: false, documentCategory: DocumentCategory.SELF_DECLARATION },
    { type: CheckType.DOCUMENT_LEGIBILITY, allowNotApplicable: false },
    { type: CheckType.APPLICANT_DETAILS_CONSISTENCY, allowNotApplicable: false },
    { type: CheckType.FEE_PAYMENT, allowNotApplicable: true },
  ],
  [Stage.SECONDARY_REVIEW]: [
    { type: CheckType.CLERK_FINDINGS_REVIEWED, allowNotApplicable: false },
    { type: CheckType.INCOME_SOURCES_REVIEWED, allowNotApplicable: false },
    { type: CheckType.INCOME_CALCULATION_VERIFIED, allowNotApplicable: false },
    { type: CheckType.DISCREPANCIES_ADDRESSED, allowNotApplicable: true },
  ],
  [Stage.FINAL_REVIEW]: [
    { type: CheckType.EVIDENCE_REVIEWED, allowNotApplicable: false },
    { type: CheckType.PRIOR_FINDINGS_REVIEWED, allowNotApplicable: false },
  ],
};

export function stageForCheck(type: CheckType): Stage {
  for (const [stage, defs] of Object.entries(STAGE_CHECKS) as [Stage, readonly CheckDefinition[]][]) {
    if (defs.some((d) => d.type === type)) return stage;
  }
  throw new Error(`Unknown check type ${type}`);
}

export function checkDefinition(type: CheckType): CheckDefinition {
  const def = STAGE_CHECKS[stageForCheck(type)].find((d) => d.type === type);
  if (!def) throw new Error(`Unknown check type ${type}`);
  return def;
}

export function isResultAllowed(type: CheckType, result: CheckResult): boolean {
  if (result === CheckResult.NOT_APPLICABLE) return checkDefinition(type).allowNotApplicable;
  return true;
}

export interface CheckState {
  checkType: CheckType;
  result: CheckResult;
}

/** A check passes when it is verified, or not applicable where that is permitted. */
export function isCheckPassing(check: CheckState): boolean {
  if (check.result === CheckResult.VERIFIED) return true;
  return check.result === CheckResult.NOT_APPLICABLE && checkDefinition(check.checkType).allowNotApplicable;
}

export interface ChecklistSummary {
  total: number;
  passing: number;
  pending: number;
  problems: number;
  complete: boolean;
}

export function summariseChecklist(stage: Stage, checks: readonly CheckState[]): ChecklistSummary {
  const defs = STAGE_CHECKS[stage];
  let passing = 0;
  let pending = 0;
  let problems = 0;
  for (const def of defs) {
    const check = checks.find((c) => c.checkType === def.type);
    if (!check || check.result === CheckResult.PENDING) pending++;
    else if (isCheckPassing(check)) passing++;
    else problems++;
  }
  return { total: defs.length, passing, pending, problems, complete: passing === defs.length };
}
