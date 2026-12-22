/**
 * Expected errors (ARCHITECTURE §8). Each carries a code and a translation key so forms can show a
 * friendly message in the user's language and keep what they typed (§19.4).
 * Unexpected faults are ordinary Errors: they are logged and caught by error boundaries.
 */

export const ERROR_CODES = [
  "VALIDATION",
  "NOT_FOUND",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "RATE_LIMITED",
  "CONFLICT",
  "ILLEGAL_TRANSITION",
  "PRICE_CHANGED",
  "PRICE_MISSING",
  "UNAVAILABLE",
  "QUOTA_EXCEEDED",
  "DUPLICATE",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Field name (dot path) → translation key, e.g. { "phone": "validation.phone" }. */
export type FieldErrors = Record<string, string>;

export interface AppErrorOptions {
  messageKey?: string;
  fieldErrors?: FieldErrors;
  /** Extra values for the translated message, e.g. { minutes: 5 }. Never personal data. */
  values?: Record<string, string | number>;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly messageKey: string;
  readonly fieldErrors?: FieldErrors;
  readonly values?: Record<string, string | number>;

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    super(options.messageKey ?? defaultMessageKey(code), { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.messageKey = options.messageKey ?? defaultMessageKey(code);
    if (options.fieldErrors) this.fieldErrors = options.fieldErrors;
    if (options.values) this.values = options.values;
  }
}

/** Every code has a message in messages/<locale>/errors.json under the same name in camelCase. */
export function defaultMessageKey(code: ErrorCode): string {
  const camel = code.toLowerCase().replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
  return `errors.${camel}`;
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/**
 * SEC-02: a record that does not exist and a record that belongs to someone else look the same.
 */
export function notFound(): AppError {
  return new AppError("NOT_FOUND");
}

/** IMP-15: someone else saved first; the update matched no document with the expected version. */
export function conflict(): AppError {
  return new AppError("CONFLICT");
}
