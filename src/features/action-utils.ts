import "server-only";
import type { z } from "zod";
import { AppError, type ActionResult } from "@/lib/errors";
import { requireActor, type SessionUser } from "@/lib/auth/session";

/** Converts a Zod error to `{ field: [messageKey] }` for form display. */
export function fieldErrors(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

/**
 * Standard server-action pipeline: authenticate → validate input → run → map errors.
 * Unexpected errors are logged server-side and surfaced only as "INTERNAL".
 */
export async function authedAction<S extends z.ZodType, T>(
  schema: S,
  raw: unknown,
  fn: (actor: SessionUser, input: z.infer<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const actor = await requireActor();
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: "VALIDATION", fieldErrors: fieldErrors(parsed.error) };
    return { ok: true, data: await fn(actor, parsed.data) };
  } catch (e) {
    return toActionError(e);
  }
}

export function toActionError(e: unknown): { ok: false; error: AppError["code"]; fieldErrors?: Record<string, string[]> } {
  if (e instanceof AppError) return { ok: false, error: e.code, fieldErrors: e.fieldErrors };
  console.error("[action] unexpected error", e instanceof Error ? e.message : e);
  return { ok: false, error: "INTERNAL" };
}
