import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { canWorkOnApplication, hasPermission, type Actor } from "@/lib/auth/permissions";
import { getEngine } from "@/lib/ai";
import { AIProviderError, type ApplicationFacts, type CheckFact, type IncomeReviewInput } from "@/lib/ai/types";
import type { AppLocale } from "@/i18n/routing";
import { assessIncome, paiseToRupees, type IncomeAssessment } from "@/lib/income";
import { stageOf } from "@/lib/workflow/machine";
import type { AIRequestInput } from "@/lib/validation/schemas";
import type { Prisma } from "@/generated/prisma/client";
import { AIStatus, AITask, CheckResult, DocumentCategory, Stage, WorkflowAction } from "@/generated/prisma/enums";
import { storage } from "@/lib/storage";
import { recordEvent } from "./audit";
import { MAX_INLINE_BYTES } from "@/lib/ai/gemini";

/** Which assistance is offered at which stage. */
export const STAGE_TASKS: Record<Stage, readonly AITask[]> = {
  [Stage.DOCUMENT_VERIFICATION]: [AITask.DOCUMENT_ANALYSIS, AITask.DRAFT_REMARKS],
  [Stage.SECONDARY_REVIEW]: [AITask.INCOME_REVIEW, AITask.DOCUMENT_ANALYSIS, AITask.DRAFT_REMARKS],
  [Stage.FINAL_REVIEW]: [AITask.CASE_SUMMARY, AITask.INCOME_REVIEW, AITask.DRAFT_REMARKS],
};

const REQUIRED_CATEGORIES = [
  DocumentCategory.IDENTITY_PROOF,
  DocumentCategory.ADDRESS_PROOF,
  DocumentCategory.INCOME_PROOF,
  DocumentCategory.SELF_DECLARATION,
];

export interface StoredAIResult {
  locale: AppLocale;
  /** Maps opaque refs used in prompts (D1, D2…) to stored documents. */
  documentRefs: Record<string, { id: string; title: string; version: number; category?: string }>;
  data: unknown;
  /** Deterministic backend computation shown alongside the AI explanation. */
  computed?: IncomeAssessment;
}

function fingerprint(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function assessmentFacts(a: IncomeAssessment): IncomeReviewInput["assessment"] {
  return {
    status: a.status,
    declaredAnnualRupees: paiseToRupees(a.declaredAnnual),
    supportedAnnualRupees: paiseToRupees(a.supportedAnnual),
    differenceRupees: paiseToRupees(a.difference),
    differencePercent: a.differenceBasisPoints === null ? null : a.differenceBasisPoints / 100,
  };
}

export interface RunAIResult {
  analysisId: string;
  status: AIStatus;
  cached: boolean;
  errorCode?: string;
  /** For DRAFT_REMARKS: the editable draft text. */
  draft?: string;
}

/**
 * Runs one AI assistance task for the officer currently responsible for the case.
 * The AI result never changes workflow state; it is stored as an advisory record.
 */
export async function runAITask(actor: Actor, input: AIRequestInput, locale: AppLocale): Promise<RunAIResult> {
  if (!hasPermission(actor.role, "ai:request")) throw new AppError("FORBIDDEN");
  const engine = getEngine();
  if (!engine) throw new AppError("AI_DISABLED");

  const app = await db.application.findUnique({
    where: { id: input.applicationId },
    include: {
      documents: { where: { isCurrent: true }, orderBy: [{ category: "asc" }, { uploadedAt: "asc" }] },
      checks: true,
      incomeEntries: { where: { removedAt: null }, orderBy: { createdAt: "asc" }, include: { document: { select: { title: true } } } },
    },
  });
  if (!app) throw new AppError("NOT_FOUND");
  if (!canWorkOnApplication(actor, app)) throw new AppError("FORBIDDEN");
  const stage = stageOf(app.status);
  if (!stage || !STAGE_TASKS[stage].includes(input.task)) throw new AppError("INVALID_TRANSITION");

  // Rate limit per officer (database-backed so it holds across serverless instances).
  const recent = await db.aIAnalysis.count({
    where: { createdById: actor.id, createdAt: { gte: new Date(Date.now() - 60_000) } },
  });
  if (recent >= env().AI_RATE_LIMIT_PER_MINUTE) throw new AppError("RATE_LIMITED");

  const facts: ApplicationFacts = {
    referenceNumber: app.referenceNumber,
    applicantName: app.applicantName,
    address: app.address,
    locality: app.locality,
    pincode: app.pincode,
    occupation: app.occupation,
    purpose: app.purpose,
    householdSize: app.householdSize,
    incomeYear: app.incomeYear,
    declaredAnnualIncomeRupees: paiseToRupees(app.declaredAnnualIncome),
  };
  const documentRefs: StoredAIResult["documentRefs"] = {};
  app.documents.forEach((d, i) => (documentRefs[`D${i + 1}`] = { id: d.id, title: d.title, version: d.version, category: d.category }));
  const refOf = (id: string | null) => Object.entries(documentRefs).find(([, v]) => v.id === id)?.[0] ?? null;
  const assessment = assessIncome(app.declaredAnnualIncome, app.incomeYear, app.incomeEntries);
  const checkFacts: CheckFact[] = app.checks.map((c) => ({ stage: c.stage, checkType: c.checkType, result: c.result, remarks: c.remarks }));

  const docVersions = app.documents.map((d) => ({ id: d.id, sha256: d.sha256, version: d.version }));
  const fp = fingerprint({
    task: input.task,
    provider: engine.provider,
    model: engine.model,
    locale,
    facts,
    docs: docVersions,
    income: input.task === AITask.DOCUMENT_ANALYSIS ? null : app.incomeEntries.map((e) => [e.id, e.amount, e.period, e.financialYear]),
    checks: input.task === AITask.CASE_SUMMARY ? checkFacts : null,
    draft: input.task === AITask.DRAFT_REMARKS ? [input.purpose, input.notes, checkFacts] : null,
  });

  // Cache: identical evidence + task + model → reuse the earlier successful analysis.
  if (!input.force && input.task !== AITask.DRAFT_REMARKS) {
    const cached = await db.aIAnalysis.findFirst({
      where: { applicationId: app.id, inputFingerprint: fp, status: AIStatus.SUCCEEDED },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (cached) return { analysisId: cached.id, status: AIStatus.SUCCEEDED, cached: true };
  }

  const pending = await db.aIAnalysis.create({
    data: {
      applicationId: app.id,
      stage,
      task: input.task,
      provider: engine.provider,
      model: engine.model,
      inputFingerprint: fp,
      inputDocumentVersions: docVersions,
      status: AIStatus.PENDING,
      createdById: actor.id,
    },
  });

  const started = Date.now();
  let data: unknown;
  let errorCode: string | undefined;
  // The engine may fall back to another model; store the one that actually answered.
  let usedModel = engine.model;
  const meta = { onModel: (m: string) => (usedModel = m) };
  try {
    switch (input.task) {
      case AITask.DOCUMENT_ANALYSIS: {
        const missingCategories = REQUIRED_CATEGORIES.filter((c) => !app.documents.some((d) => d.category === c));
        const totalBytes = app.documents.reduce((s, d) => s + d.fileSize, 0);
        if (engine.provider === "gemini" && totalBytes > MAX_INLINE_BYTES) throw new AIProviderError("INPUT_TOO_LARGE");
        const documents = await Promise.all(
          app.documents.map(async (d, i) => ({
            ref: `D${i + 1}`,
            title: d.title,
            category: d.category,
            mimeType: d.mimeType,
            bytes: await storage().get(d.storageKey),
          })),
        );
        const result = await engine.analyzeDocuments({ locale, application: facts, documents, missingCategories }, meta);
        // Drop references to documents that were not part of the input (hallucinated refs).
        result.findings = result.findings.map((f) =>
          f.documentRef && !documentRefs[f.documentRef] ? { ...f, documentRef: undefined } : f,
        );
        result.documents = result.documents.filter((d) => documentRefs[d.documentRef]);
        data = result;
        break;
      }
      case AITask.INCOME_REVIEW: {
        data = await engine.reviewIncome(
          {
            locale,
            application: facts,
            assessment: assessmentFacts(assessment),
            lines: assessment.lines.map((l, i) => {
              const entry = app.incomeEntries.find((e) => e.id === l.entryId)!;
              return {
                ref: `E${i + 1}`,
                source: l.source,
                description: l.description,
                period: entry.period,
                amountRupees: paiseToRupees(entry.amount),
                annualRupees: paiseToRupees(l.annualAmount),
                financialYear: entry.financialYear,
                counted: l.counted,
                flags: l.flags,
                documentTitle: entry.document?.title ?? null,
              };
            }),
            clerkRemarks: app.checks
              .filter((c) => c.stage === Stage.DOCUMENT_VERIFICATION && c.remarks)
              .map((c) => `${c.checkType}: ${c.remarks}`),
          },
          meta,
        );
        break;
      }
      case AITask.CASE_SUMMARY: {
        const [returnCount, lastDocAnalysis] = await Promise.all([
          db.workflowEvent.count({ where: { applicationId: app.id, action: WorkflowAction.RETURNED } }),
          db.aIAnalysis.findFirst({
            where: { applicationId: app.id, task: AITask.DOCUMENT_ANALYSIS, status: AIStatus.SUCCEEDED },
            orderBy: { createdAt: "desc" },
            select: { result: true },
          }),
        ]);
        const prior = (lastDocAnalysis?.result as unknown as StoredAIResult | null)?.data as
          { findings?: { explanation: string }[] } | undefined;
        data = await engine.summariseCase(
          {
            locale,
            application: facts,
            checks: checkFacts,
            documents: app.documents.map((d) => ({
              ref: refOf(d.id)!,
              title: d.title,
              category: d.category,
              status: d.verificationStatus,
              remarks: d.officerRemarks,
            })),
            income: assessmentFacts(assessment),
            returnCount,
            latestFindings: (prior?.findings ?? []).slice(0, 10).map((f) => f.explanation),
          },
          meta,
        );
        break;
      }
      case AITask.DRAFT_REMARKS: {
        data = await engine.draftRemarks(
          {
            locale,
            purpose: input.purpose ?? "RETURN",
            officerNotes: input.notes ?? "",
            referenceNumber: app.referenceNumber,
            stage,
            issues: checkFacts.filter((c) => c.result === CheckResult.NEEDS_CLARIFICATION || c.result === CheckResult.MISSING),
            income: assessment.status === "NO_EVIDENCE" ? null : assessmentFacts(assessment),
          },
          meta,
        );
        break;
      }
    }
  } catch (e) {
    errorCode = e instanceof AIProviderError ? e.code : "UNAVAILABLE";
    // Never log document contents or keys; only the classified error.
    console.error(`[ai] task=${input.task} app=${app.id} failed: ${errorCode}`);
  }

  const latencyMs = Date.now() - started;
  const stored: StoredAIResult | undefined = data
    ? {
        locale,
        documentRefs,
        data,
        computed: input.task === AITask.INCOME_REVIEW || input.task === AITask.CASE_SUMMARY ? assessment : undefined,
      }
    : undefined;

  await db.$transaction(async (tx) => {
    await tx.aIAnalysis.update({
      where: { id: pending.id },
      data: {
        status: data ? AIStatus.SUCCEEDED : AIStatus.FAILED,
        model: usedModel,
        result: stored ? (stored as unknown as Prisma.InputJsonValue) : undefined,
        errorCode: errorCode ?? null,
        latencyMs,
        completedAt: new Date(),
      },
    });
    await recordEvent(tx, {
      applicationId: app.id,
      actor,
      action: data ? WorkflowAction.AI_ANALYSIS_COMPLETED : WorkflowAction.AI_ANALYSIS_FAILED,
      metadata: { analysisId: pending.id, task: input.task, provider: engine.provider, model: usedModel, errorCode: errorCode ?? null },
    });
  });

  const draft = input.task === AITask.DRAFT_REMARKS && data ? (data as { remarks: string }).remarks : undefined;
  return { analysisId: pending.id, status: data ? AIStatus.SUCCEEDED : AIStatus.FAILED, cached: false, errorCode, draft };
}

/** Officer feedback on an AI result (used for quality measurement). */
export async function recordAIFeedback(
  actor: Actor,
  input: { analysisId: string; feedback: Prisma.AIAnalysisUpdateInput["feedback"]; note?: string },
) {
  const analysis = await db.aIAnalysis.findUnique({
    where: { id: input.analysisId },
    select: { id: true, applicationId: true, status: true, task: true },
  });
  if (!analysis || analysis.status !== AIStatus.SUCCEEDED) throw new AppError("NOT_FOUND");
  const app = await db.application.findUniqueOrThrow({
    where: { id: analysis.applicationId },
    select: { status: true, assignedOfficerId: true },
  });
  if (!canWorkOnApplication(actor, app)) throw new AppError("FORBIDDEN");
  await db.$transaction(async (tx) => {
    await tx.aIAnalysis.update({
      where: { id: analysis.id },
      data: { feedback: input.feedback, feedbackNote: input.note?.trim() || null, feedbackById: actor.id, feedbackAt: new Date() },
    });
    await recordEvent(tx, {
      applicationId: analysis.applicationId,
      actor,
      action: WorkflowAction.AI_FEEDBACK_RECORDED,
      metadata: { analysisId: analysis.id, task: analysis.task, feedback: String(input.feedback) },
    });
  });
}
