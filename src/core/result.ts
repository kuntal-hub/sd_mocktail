import type { ZodError } from "zod";
import { AppError, type ErrorCode, type FieldErrors, isAppError } from "./errors";

/**
 * What every server action returns (D-050). Errors carry a translation key, never raw text,
 * so the client shows them in the user's language.
 */
export interface ResultError {
  code: ErrorCode;
  messageKey: string;
  fieldErrors?: FieldErrors;
  values?: Record<string, string | number>;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: ResultError };

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function fail(error: AppError): Result<never> {
  const out: ResultError = { code: error.code, messageKey: error.messageKey };
  if (error.fieldErrors) out.fieldErrors = error.fieldErrors;
  if (error.values) out.values = error.values;
  return { ok: false, error: out };
}

/**
 * Turns a Zod error into a VALIDATION AppError. Schemas use translation keys as messages,
 * e.g. z.string().min(1, "validation.required"); anything else falls back to "validation.invalid".
 */
export function fromZodError(error: ZodError): AppError {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const path = issue.path.map(String).join(".") || "_form";
    if (fieldErrors[path]) continue;
    fieldErrors[path] = issue.message.startsWith("validation.") ? issue.message : "validation.invalid";
  }
  return new AppError("VALIDATION", { fieldErrors });
}

/**
 * Runs an action body and converts expected errors to a failed Result.
 * Unexpected errors are re-thrown so the error boundary and server log see them.
 */
export async function toResult<T>(body: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await body());
  } catch (error) {
    if (isAppError(error)) return fail(error);
    if (isZodError(error)) return fail(fromZodError(error));
    throw error;
  }
}

function isZodError(value: unknown): value is ZodError {
  return (
    typeof value === "object" &&
    value !== null &&
    "issues" in value &&
    Array.isArray((value as { issues: unknown }).issues) &&
    (value as { name?: unknown }).name === "ZodError"
  );
}
