import { createTranslator } from "next-intl";
import { extractText } from "unpdf";
import type { AppLocale } from "@/i18n/routing";
import { TOLERANCE } from "@/lib/income";
import hi from "@/messages/hi.json";
import en from "@/messages/en.json";
import mr from "@/messages/mr.json";
import {
  CaseSummarySchema,
  DocumentAnalysisSchema,
  DraftRemarksSchema,
  IncomeReviewSchema,
  type ExtractedDocument,
  type Finding,
} from "./schemas";
import { addressConsistent, extractFields, hasAnyField, looksLikeInjection, namesMatch } from "./demo-extract";
import type { AIEngine, CaseSummaryInput, DocumentAnalysisInput, DraftRemarksInput, IncomeReviewInput } from "./types";

const MESSAGES = { hi, en, mr } as const;

type Translate = (key: string, values?: Record<string, string | number>) => string;

/** Dynamic keys (e.g. `check.${type}`) are used here, so the translator is loosely typed. */
function translator(locale: AppLocale): Translate {
  return createTranslator({ locale, messages: MESSAGES[locale], namespace: "aiDemo" }) as unknown as Translate;
}

function formatRupees(locale: AppLocale, rupees: number): string {
  // Marathi ICU data uses Western grouping; offices write lakh grouping (2,40,000).
  const tag = locale === "hi" ? "hi-IN" : "en-IN";
  return new Intl.NumberFormat(tag, { style: "currency", currency: "INR", maximumFractionDigits: 0, numberingSystem: "latn" }).format(
    rupees,
  );
}

/**
 * Deterministic, rule-based stand-in for the AI provider. Used when no API key is
 * configured (AI_MODE=demo). Results are stored with provider "demo" and the UI
 * labels them clearly as simulated — they are never presented as live AI output.
 */
export class DemoEngine implements AIEngine {
  readonly provider = "demo" as const;
  readonly model = "rule-based-v1";

  async analyzeDocuments(input: DocumentAnalysisInput) {
    const t = translator(input.locale);
    const app = input.application;
    const documents: ExtractedDocument[] = [];
    const findings: Finding[] = [];

    for (const cat of input.missingCategories) {
      findings.push({
        type: "MISSING_DOCUMENT",
        severity: "HIGH",
        explanation: t("missingCategory", { category: t(`category.${cat}`) }),
        suggestedVerification: t("missingCategoryAction"),
      });
    }

    for (const doc of input.documents) {
      if (doc.mimeType !== "application/pdf") {
        documents.push({
          documentRef: doc.ref,
          detectedType: doc.title,
          readability: "PARTIALLY_READABLE",
          unreadableSections: [t("imageNotRead")],
        });
        findings.push({
          type: "OTHER",
          severity: "LOW",
          documentRef: doc.ref,
          explanation: t("imageNotRead"),
          suggestedVerification: t("manualRead"),
        });
        continue;
      }
      let pages: string[] = [];
      try {
        pages = (await extractText(new Uint8Array(doc.bytes), { mergePages: false })).text;
      } catch {
        pages = [];
      }
      const text = pages.join("\n");
      const f = extractFields(text);

      if (looksLikeInjection(text)) {
        findings.push({
          type: "OTHER",
          severity: "HIGH",
          documentRef: doc.ref,
          explanation: t("injection"),
          suggestedVerification: t("injectionAction"),
        });
      }

      if (!hasAnyField(f)) {
        documents.push({ documentRef: doc.ref, detectedType: doc.title, readability: "UNREADABLE", unreadableSections: [t("noFields")] });
        findings.push({
          type: "UNREADABLE",
          severity: "HIGH",
          documentRef: doc.ref,
          page: 1,
          explanation: t("unreadable", { title: doc.title }),
          suggestedVerification: t("unreadableAction"),
        });
        continue;
      }

      const missing: string[] = [];
      if (doc.category === "INCOME_PROOF") {
        if (f.incomeAmountRupees === undefined) missing.push(t("field.income"));
        if (!f.financialYear) missing.push(t("field.financialYear"));
      }
      if (!f.name) missing.push(t("field.name"));
      documents.push({
        documentRef: doc.ref,
        detectedType: f.documentType ?? doc.title,
        readability: "READABLE",
        applicantName: f.name,
        address: f.address,
        incomeAmountRupees: f.incomeAmountRupees,
        incomePeriod: f.incomePeriod,
        incomeSource: f.incomeSource,
        financialYear: f.financialYear,
        issuer: f.issuer,
        relevantDates: f.dates.length ? f.dates : undefined,
        missingInformation: missing.length ? missing : undefined,
      });

      if (missing.length) {
        findings.push({
          type: "MISSING_INFORMATION",
          severity: "MEDIUM",
          documentRef: doc.ref,
          page: 1,
          explanation: t("missingInfo", { fields: missing.join(", ") }),
          suggestedVerification: t("missingInfoAction"),
        });
      }
      if (f.name && !namesMatch(f.name, app.applicantName) && doc.category !== "INCOME_PROOF") {
        findings.push({
          type: "NAME_MISMATCH",
          severity: "MEDIUM",
          documentRef: doc.ref,
          page: 1,
          evidence: f.name,
          explanation: t("nameMismatch", { doc: f.name, app: app.applicantName }),
          suggestedVerification: t("nameMismatchAction"),
        });
      }
      if (f.address && !addressConsistent(f.address, app.locality, app.pincode)) {
        findings.push({
          type: "ADDRESS_MISMATCH",
          severity: "MEDIUM",
          documentRef: doc.ref,
          page: 1,
          evidence: f.address,
          explanation: t("addressMismatch", { locality: app.locality }),
          suggestedVerification: t("addressMismatchAction"),
        });
      }
      if (f.financialYear && f.financialYear !== app.incomeYear) {
        findings.push({
          type: "PERIOD_MISMATCH",
          severity: "MEDIUM",
          documentRef: doc.ref,
          page: 1,
          evidence: f.financialYear,
          explanation: t("periodMismatch", { doc: f.financialYear, app: app.incomeYear }),
          suggestedVerification: t("periodMismatchAction"),
        });
      }
      if (f.incomeAmountRupees !== undefined && doc.category === "INCOME_PROOF") {
        const annual = f.incomePeriod === "MONTHLY" ? f.incomeAmountRupees * 12 : f.incomeAmountRupees;
        const diff = annual - app.declaredAnnualIncomeRupees;
        const allowed = Math.max(TOLERANCE.absolutePaise / 100, (app.declaredAnnualIncomeRupees * TOLERANCE.basisPoints) / 10_000);
        if (Math.abs(diff) > allowed) {
          findings.push({
            type: "INCOME_MISMATCH",
            severity: "HIGH",
            documentRef: doc.ref,
            page: 1,
            evidence: formatRupees(input.locale, f.incomeAmountRupees) + (f.incomePeriod === "MONTHLY" ? " / month" : ""),
            explanation: t("incomeMismatch", {
              doc: formatRupees(input.locale, annual),
              app: formatRupees(input.locale, app.declaredAnnualIncomeRupees),
              diff: formatRupees(input.locale, Math.abs(diff)),
            }),
            suggestedVerification: t("incomeMismatchAction"),
          });
        }
      }
    }

    const overview =
      findings.length === 0
        ? t("overviewClean", { count: input.documents.length })
        : t("overviewIssues", { count: input.documents.length, findings: findings.length });
    return DocumentAnalysisSchema.parse({ overview, documents, findings });
  }

  async reviewIncome(input: IncomeReviewInput) {
    const t = translator(input.locale);
    const a = input.assessment;
    const fmt = (n: number) => formatRupees(input.locale, n);
    const observations: {
      type: "DIFFERENCE" | "DUPLICATE" | "PERIOD" | "SOURCE_MISSING" | "AMBIGUITY" | "OTHER";
      severity: "LOW" | "MEDIUM" | "HIGH";
      explanation: string;
      evidence?: string;
    }[] = [];

    let explanation: string;
    switch (a.status) {
      case "NO_EVIDENCE":
        explanation = t("income.noEvidence", { declared: fmt(a.declaredAnnualRupees) });
        observations.push({ type: "SOURCE_MISSING", severity: "HIGH", explanation: t("income.noEvidenceObs") });
        break;
      case "MATCH":
        explanation = t("income.match", { declared: fmt(a.declaredAnnualRupees) });
        break;
      case "WITHIN_TOLERANCE":
        explanation = t("income.withinTolerance", {
          declared: fmt(a.declaredAnnualRupees),
          supported: fmt(a.supportedAnnualRupees),
          diff: fmt(Math.abs(a.differenceRupees)),
        });
        break;
      default:
        explanation = t(a.differenceRupees > 0 ? "income.higher" : "income.lower", {
          declared: fmt(a.declaredAnnualRupees),
          supported: fmt(a.supportedAnnualRupees),
          diff: fmt(Math.abs(a.differenceRupees)),
          percent: a.differencePercent ?? 0,
        });
        observations.push({
          type: "DIFFERENCE",
          severity: "HIGH",
          explanation: t("income.differenceObs", { diff: fmt(Math.abs(a.differenceRupees)) }),
        });
    }
    for (const line of input.lines) {
      if (line.flags.includes("POSSIBLE_DUPLICATE")) {
        observations.push({
          type: "DUPLICATE",
          severity: "MEDIUM",
          explanation: t("income.duplicateObs", { description: line.description }),
          evidence: line.documentTitle ?? undefined,
        });
      }
      if (line.flags.includes("PERIOD_MISMATCH")) {
        observations.push({
          type: "PERIOD",
          severity: "MEDIUM",
          explanation: t("income.periodObs", { description: line.description, year: line.financialYear }),
          evidence: line.documentTitle ?? undefined,
        });
      }
      if (line.flags.includes("CONFLICTING_AMOUNTS")) {
        observations.push({
          type: "AMBIGUITY",
          severity: "MEDIUM",
          explanation: t("income.conflictObs", { description: line.description }),
          evidence: line.documentTitle ?? undefined,
        });
      }
      if (line.flags.includes("ANNUALISED")) {
        observations.push({
          type: "OTHER",
          severity: "LOW",
          explanation: t("income.annualisedObs", {
            description: line.description,
            monthly: fmt(line.amountRupees),
            annual: fmt(line.annualRupees),
          }),
        });
      }
    }

    const questions: string[] = [];
    if (a.status === "DISCREPANCY" && a.differenceRupees > 0) questions.push(t("income.qHigher"));
    if (a.status === "DISCREPANCY" && a.differenceRupees < 0) questions.push(t("income.qLower"));
    if (a.status === "NO_EVIDENCE") questions.push(t("income.qNoEvidence"));
    if (input.application.householdSize > 1) questions.push(t("income.qHousehold"));

    return IncomeReviewSchema.parse({
      explanation,
      observations: observations.slice(0, 12),
      clarificationQuestions: questions.slice(0, 6),
      suggestedVerification: [t("income.verify1"), t("income.verify2")],
    });
  }

  async summariseCase(input: CaseSummaryInput) {
    const t = translator(input.locale);
    const a = input.application;
    const fmt = (n: number) => formatRupees(input.locale, n);
    const completed = input.checks
      .filter((c) => c.result === "VERIFIED" || c.result === "NOT_APPLICABLE")
      .map((c) => `${t(`stage.${c.stage}`)}: ${t(`check.${c.checkType}`)}`);
    const issues = input.checks
      .filter((c) => c.result === "NEEDS_CLARIFICATION" || c.result === "MISSING")
      .map((c) => ({
        issue: `${t(`check.${c.checkType}`)}: ${c.remarks ?? t(`result.${c.result}`)}`,
        severity: "HIGH" as "LOW" | "MEDIUM" | "HIGH",
      }));
    if (input.income.status === "DISCREPANCY") {
      issues.push({ issue: t("summary.incomeIssue", { diff: fmt(Math.abs(input.income.differenceRupees)) }), severity: "HIGH" });
    }
    for (const d of input.documents.filter((d) => d.status === "NEEDS_CLARIFICATION" || d.status === "INVALID")) {
      issues.push({ issue: t("summary.documentIssue", { title: d.title, remarks: d.remarks ?? "" }), severity: "MEDIUM" });
    }
    const summary = t("summary.text", {
      name: a.applicantName,
      locality: a.locality,
      occupation: a.occupation,
      year: a.incomeYear,
      declared: fmt(a.declaredAnnualIncomeRupees),
      supported: fmt(input.income.supportedAnnualRupees),
      purpose: a.purpose,
      returns: input.returnCount,
    });
    return CaseSummarySchema.parse({
      summary,
      completedChecks: completed.slice(0, 16),
      outstandingIssues: issues.slice(0, 12),
      keyEvidence: input.documents
        .slice(0, 12)
        .map((d) => ({ documentRef: d.ref, description: `${d.title} — ${t(`docStatus.${d.status}`)}` })),
      clarificationQuestions: issues.length ? [t("summary.q1")] : [],
    });
  }

  async draftRemarks(input: DraftRemarksInput) {
    const t = translator(input.locale);
    const issueLines = input.issues.map((i) => `• ${t(`check.${i.checkType}`)}${i.remarks ? `: ${i.remarks}` : ""}`);
    const notes = input.officerNotes.trim();
    let remarks: string;
    switch (input.purpose) {
      case "RETURN":
        remarks = [t("remarks.returnIntro", { ref: input.referenceNumber }), ...issueLines, notes, t("remarks.returnOutro")]
          .filter(Boolean)
          .join("\n");
        break;
      case "REJECT":
        remarks = [t("remarks.rejectIntro", { ref: input.referenceNumber }), ...issueLines, notes, t("remarks.rejectOutro")]
          .filter(Boolean)
          .join("\n");
        break;
      case "APPROVE":
        remarks = [t("remarks.approve", { ref: input.referenceNumber }), notes].filter(Boolean).join("\n");
        break;
      default:
        remarks = [t("remarks.forward", { ref: input.referenceNumber }), notes].filter(Boolean).join("\n");
    }
    return DraftRemarksSchema.parse({ remarks: remarks.slice(0, 1500) });
  }
}
