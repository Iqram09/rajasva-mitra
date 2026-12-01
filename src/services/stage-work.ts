import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { canUploadDocuments, canWorkOnApplication, type Actor } from "@/lib/auth/permissions";
import { isResultAllowed, stageForCheck } from "@/lib/workflow/checks";
import { stageOf } from "@/lib/workflow/machine";
import { rupeesToPaise } from "@/lib/income";
import { extensionFor, sanitiseFileName, validateUpload } from "@/lib/validation/files";
import type { IncomeEntryInput, RecordCheckInput } from "@/lib/validation/schemas";
import { storage } from "@/lib/storage";
import { CheckResult, DocumentCategory, DocumentStatus, EntryOrigin, WorkflowAction } from "@/generated/prisma/enums";
import { lockApplication } from "./access";
import { recordEvent } from "./audit";

/** Records one checklist result. Only the assigned officer of the current stage may do so. */
export async function recordCheck(actor: Actor, input: RecordCheckInput) {
  const stage = stageForCheck(input.checkType);
  if (!isResultAllowed(input.checkType, input.result)) throw new AppError("VALIDATION");
  if (input.result === CheckResult.PENDING) throw new AppError("VALIDATION");
  const needsRemark = input.result === CheckResult.NEEDS_CLARIFICATION || input.result === CheckResult.MISSING;
  if (needsRemark && !(input.remarks ?? "").trim()) throw new AppError("VALIDATION", "remarks required", { remarks: ["required"] });

  return db.$transaction(async (tx) => {
    const app = await lockApplication(tx, input.applicationId);
    if (!canWorkOnApplication(actor, app) || stageOf(app.status) !== stage) throw new AppError("FORBIDDEN");

    if (input.documentId) {
      const doc = await tx.document.findFirst({ where: { id: input.documentId, applicationId: app.id }, select: { id: true } });
      if (!doc) throw new AppError("VALIDATION");
    }
    const previous = await tx.verificationCheck.findUnique({
      where: { applicationId_stage_checkType: { applicationId: app.id, stage, checkType: input.checkType } },
      select: { result: true },
    });
    const now = new Date();
    const check = await tx.verificationCheck.upsert({
      where: { applicationId_stage_checkType: { applicationId: app.id, stage, checkType: input.checkType } },
      create: {
        applicationId: app.id,
        stage,
        checkType: input.checkType,
        result: input.result,
        remarks: input.remarks?.trim() || null,
        documentId: input.documentId ?? null,
        verifiedById: actor.id,
        verifiedAt: now,
      },
      update: {
        result: input.result,
        remarks: input.remarks?.trim() || null,
        documentId: input.documentId ?? null,
        verifiedById: actor.id,
        verifiedAt: now,
      },
    });
    await recordEvent(tx, {
      applicationId: app.id,
      actor,
      action: WorkflowAction.CHECK_RECORDED,
      remarks: input.remarks,
      metadata: { checkType: input.checkType, stage, from: previous?.result ?? CheckResult.PENDING, to: input.result },
    });
    return check;
  });
}

export interface UploadInput {
  applicationId: string;
  category: DocumentCategory;
  title: string;
  replacesId?: string | null;
  fileName: string;
  bytes: Uint8Array;
}

/**
 * Stores a document in private storage and records it. File type is determined by
 * magic bytes (not the browser's claim); size is capped. Replacing a document keeps
 * the previous version for the audit trail.
 */
export async function uploadDocument(actor: Actor, input: UploadInput) {
  const check = validateUpload(input.bytes);
  if (!check.ok) throw new AppError(check.error);

  // Authorisation is checked before touching storage.
  const pre = await db.application.findUnique({
    where: { id: input.applicationId },
    select: { id: true, status: true, assignedOfficerId: true },
  });
  if (!pre) throw new AppError("NOT_FOUND");
  if (!canUploadDocuments(actor, pre)) throw new AppError("FORBIDDEN");

  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const storageKey = `applications/${input.applicationId}/${randomUUID()}.${extensionFor(check.mime)}`;
  await storage().put(storageKey, Buffer.from(input.bytes), check.mime);

  return db.$transaction(async (tx) => {
    const app = await lockApplication(tx, input.applicationId);
    if (!canUploadDocuments(actor, app)) throw new AppError("FORBIDDEN");

    let version = 1;
    if (input.replacesId) {
      const old = await tx.document.findFirst({
        where: { id: input.replacesId, applicationId: app.id, isCurrent: true },
        select: { id: true, version: true },
      });
      if (!old) throw new AppError("VALIDATION");
      version = old.version + 1;
      await tx.document.update({ where: { id: old.id }, data: { isCurrent: false } });
    }

    const doc = await tx.document.create({
      data: {
        applicationId: app.id,
        category: input.category,
        title: input.title.trim(),
        fileName: sanitiseFileName(input.fileName),
        mimeType: check.mime,
        fileSize: input.bytes.byteLength,
        storageKey,
        sha256,
        version,
        replacesId: input.replacesId ?? null,
        uploadedById: actor.id,
      },
    });
    await recordEvent(tx, {
      applicationId: app.id,
      actor,
      action: WorkflowAction.DOCUMENT_UPLOADED,
      metadata: { documentId: doc.id, title: doc.title, category: doc.category, version, replaces: input.replacesId ?? null },
    });
    return doc;
  });
}

export async function setDocumentStatus(actor: Actor, input: { documentId: string; status: DocumentStatus; remarks?: string }) {
  if (input.status !== DocumentStatus.VERIFIED && input.status !== DocumentStatus.PENDING && !(input.remarks ?? "").trim()) {
    throw new AppError("VALIDATION", "remarks required", { remarks: ["required"] });
  }
  const doc = await db.document.findUnique({
    where: { id: input.documentId },
    select: { id: true, applicationId: true, title: true, verificationStatus: true, isCurrent: true },
  });
  if (!doc) throw new AppError("NOT_FOUND");
  return db.$transaction(async (tx) => {
    const app = await lockApplication(tx, doc.applicationId);
    if (!canWorkOnApplication(actor, app) || !doc.isCurrent) throw new AppError("FORBIDDEN");
    const updated = await tx.document.update({
      where: { id: doc.id },
      data: {
        verificationStatus: input.status,
        officerRemarks: input.remarks?.trim() || null,
        verifiedById: actor.id,
        verifiedAt: new Date(),
      },
    });
    await recordEvent(tx, {
      applicationId: app.id,
      actor,
      action: WorkflowAction.DOCUMENT_STATUS_CHANGED,
      remarks: input.remarks,
      metadata: { documentId: doc.id, title: doc.title, from: doc.verificationStatus, to: input.status },
    });
    return updated;
  });
}

/** Adds officer-confirmed income evidence (optionally accepted from an AI suggestion). */
export async function addIncomeEntry(actor: Actor, input: IncomeEntryInput) {
  return db.$transaction(async (tx) => {
    const app = await lockApplication(tx, input.applicationId);
    if (!canWorkOnApplication(actor, app)) throw new AppError("FORBIDDEN");
    if (input.documentId) {
      const doc = await tx.document.findFirst({ where: { id: input.documentId, applicationId: app.id }, select: { id: true } });
      if (!doc) throw new AppError("VALIDATION");
    }
    let origin: EntryOrigin = EntryOrigin.OFFICER_ENTERED;
    if (input.aiAnalysisId) {
      const analysis = await tx.aIAnalysis.findFirst({ where: { id: input.aiAnalysisId, applicationId: app.id }, select: { id: true } });
      if (!analysis) throw new AppError("VALIDATION");
      origin = EntryOrigin.AI_SUGGESTED;
    }
    const entry = await tx.incomeEntry.create({
      data: {
        applicationId: app.id,
        documentId: input.documentId ?? null,
        source: input.source,
        description: input.description,
        period: input.period,
        amount: rupeesToPaise(input.amountRupees),
        financialYear: input.financialYear,
        origin,
        aiAnalysisId: input.aiAnalysisId ?? null,
        createdById: actor.id,
      },
    });
    await recordEvent(tx, {
      applicationId: app.id,
      actor,
      action: WorkflowAction.INCOME_ENTRY_ADDED,
      metadata: {
        entryId: entry.id,
        source: entry.source,
        period: entry.period,
        amount: entry.amount,
        financialYear: entry.financialYear,
        origin,
      },
    });
    return entry;
  });
}

/** Income entries are never deleted; removal is a soft, audited operation. */
export async function removeIncomeEntry(actor: Actor, entryId: string) {
  const entry = await db.incomeEntry.findUnique({
    where: { id: entryId },
    select: { id: true, applicationId: true, removedAt: true, amount: true, source: true },
  });
  if (!entry || entry.removedAt) throw new AppError("NOT_FOUND");
  return db.$transaction(async (tx) => {
    const app = await lockApplication(tx, entry.applicationId);
    if (!canWorkOnApplication(actor, app)) throw new AppError("FORBIDDEN");
    await tx.incomeEntry.update({ where: { id: entry.id }, data: { removedAt: new Date(), removedById: actor.id } });
    await recordEvent(tx, {
      applicationId: app.id,
      actor,
      action: WorkflowAction.INCOME_ENTRY_REMOVED,
      metadata: { entryId: entry.id, source: entry.source, amount: entry.amount },
    });
  });
}
