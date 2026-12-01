"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { isAppLocale } from "@/i18n/routing";
import { requireActor } from "@/lib/auth/session";
import { AppError, type ActionResult } from "@/lib/errors";
import {
  AIFeedbackSchema,
  AIRequestSchema,
  CreateApplicationSchema,
  DocumentStatusSchema,
  IncomeEntrySchema,
  ReasonSchema,
  ReassignSchema,
  RecordCheckSchema,
  TransitionSchema,
  UploadMetaSchema,
} from "@/lib/validation/schemas";
import { createApplication } from "@/services/applications";
import { recordAIFeedback, runAITask, type RunAIResult } from "@/services/ai";
import { addIncomeEntry, recordCheck, removeIncomeEntry, setDocumentStatus, uploadDocument } from "@/services/stage-work";
import { performTransition, reassignApplication, type TransitionOutcome } from "@/services/workflow";
import { authedAction, toActionError } from "../action-utils";

function refresh(applicationId: string) {
  revalidatePath(`/[locale]/applications/${applicationId}`, "page");
}

export async function transitionAction(raw: unknown): Promise<ActionResult<TransitionOutcome>> {
  return authedAction(TransitionSchema, raw, async (actor, input) => {
    // Non-empty reasons must meet the minimum length (required-ness is enforced by the state machine).
    if (input.reason !== undefined && input.reason.trim() !== "" && !ReasonSchema.safeParse(input.reason).success) {
      throw new AppError("REASON_REQUIRED");
    }
    const outcome = await performTransition(actor, input);
    refresh(input.applicationId);
    return outcome;
  });
}

export async function recordCheckAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return authedAction(RecordCheckSchema, raw, async (actor, input) => {
    const check = await recordCheck(actor, input);
    refresh(input.applicationId);
    return { id: check.id };
  });
}

export async function setDocumentStatusAction(raw: unknown): Promise<ActionResult> {
  return authedAction(DocumentStatusSchema, raw, async (actor, input) => {
    const doc = await setDocumentStatus(actor, input);
    refresh(doc.applicationId);
    return undefined;
  });
}

export async function uploadDocumentAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requireActor();
    const meta = UploadMetaSchema.safeParse({
      applicationId: formData.get("applicationId"),
      category: formData.get("category"),
      title: formData.get("title"),
      replacesId: formData.get("replacesId") || null,
    });
    if (!meta.success) return { ok: false, error: "VALIDATION" };
    const file = formData.get("file");
    if (!(file instanceof File)) return { ok: false, error: "VALIDATION", fieldErrors: { file: ["required"] } };
    const doc = await uploadDocument(actor, {
      ...meta.data,
      fileName: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
    refresh(meta.data.applicationId);
    return { ok: true, data: { id: doc.id } };
  } catch (e) {
    return toActionError(e);
  }
}

export async function addIncomeEntryAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return authedAction(IncomeEntrySchema, raw, async (actor, input) => {
    const entry = await addIncomeEntry(actor, input);
    refresh(input.applicationId);
    return { id: entry.id };
  });
}

export async function removeIncomeEntryAction(raw: unknown): Promise<ActionResult> {
  return authedAction(
    z.object({ entryId: z.string().min(1).max(40), applicationId: z.string().min(1).max(40) }),
    raw,
    async (actor, input) => {
      await removeIncomeEntry(actor, input.entryId);
      refresh(input.applicationId);
      return undefined;
    },
  );
}

export async function requestAIAction(raw: unknown): Promise<ActionResult<RunAIResult>> {
  return authedAction(AIRequestSchema, raw, async (actor, input) => {
    const locale = await getLocale();
    const result = await runAITask(actor, input, isAppLocale(locale) ? locale : "hi");
    refresh(input.applicationId);
    return result;
  });
}

export async function aiFeedbackAction(raw: unknown): Promise<ActionResult> {
  return authedAction(AIFeedbackSchema.extend({ applicationId: z.string().min(1).max(40) }), raw, async (actor, input) => {
    await recordAIFeedback(actor, input);
    refresh(input.applicationId);
    return undefined;
  });
}

export async function reassignAction(raw: unknown): Promise<ActionResult<TransitionOutcome>> {
  return authedAction(ReassignSchema, raw, async (actor, input) => {
    const outcome = await reassignApplication(actor, input);
    refresh(input.applicationId);
    return outcome;
  });
}

export async function createApplicationAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return authedAction(CreateApplicationSchema, raw, async (actor, input) => {
    const app = await createApplication(actor, input);
    revalidatePath("/[locale]/applications", "page");
    return { id: app.id };
  });
}
