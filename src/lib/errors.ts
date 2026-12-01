/**
 * Typed application errors. Error *codes* cross the server/client boundary; the UI
 * translates them via the `errors.*` message keys, so no internal detail leaks.
 */
export const ERROR_CODES = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION",
  "CONFLICT",
  "INVALID_TRANSITION",
  "FORBIDDEN_ROLE",
  "NOT_ASSIGNED",
  "REASON_REQUIRED",
  "CHECKLIST_INCOMPLETE",
  "CONFIRMATION_REQUIRED",
  "ALREADY_DECIDED",
  "RATE_LIMITED",
  "AI_UNAVAILABLE",
  "AI_DISABLED",
  "FILE_TOO_LARGE",
  "FILE_TYPE",
  "INVALID_CREDENTIALS",
  "ACCOUNT_DISABLED",
  "INTERNAL",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message?: string,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message ?? code);
    this.name = "AppError";
  }
}

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: ErrorCode; fieldErrors?: Record<string, string[]> };

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}
