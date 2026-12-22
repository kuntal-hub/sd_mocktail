/**
 * Audit diffs record only the fields that changed (ENT-16, SEC-09), with secrets redacted.
 */

export interface FieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

export const REDACTED = "[redacted]";

/** Field names (last path segment) whose values are never written to the audit log. */
const SECRET_FIELD_RE = /(password|secret|token|backupcodes|otp|apikey|tokenhash|hash)$/i;

export function isSecretField(path: string): boolean {
  const last = path.split(".").pop() ?? path;
  return SECRET_FIELD_RE.test(last);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

/** Turns dates and ObjectId-like values into comparable, log-friendly primitives. */
function normalise(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (
    typeof value === "object" &&
    value !== null &&
    "toHexString" in value &&
    typeof (value as { toHexString: unknown }).toHexString === "function"
  ) {
    return (value as { toHexString: () => string }).toHexString();
  }
  if (Array.isArray(value)) return value.map(normalise);
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) out[key] = normalise(value[key]);
    return out;
  }
  return value;
}

function flatten(value: unknown, prefix: string, out: Map<string, unknown>): void {
  if (isPlainObject(value) && Object.keys(value).length > 0) {
    for (const key of Object.keys(value)) {
      flatten(value[key], prefix ? `${prefix}.${key}` : key, out);
    }
    return;
  }
  out.set(prefix, value);
}

const IGNORED_FIELDS = new Set(["updatedAt", "createdAt", "version", "__v", "_id"]);

export interface DiffOptions {
  /** Only compare these top-level fields. */
  fields?: readonly string[];
  /** Extra top-level fields to ignore. */
  ignore?: readonly string[];
}

/**
 * Compares two plain snapshots of a record and returns only what changed.
 * Nested objects are compared leaf by leaf (dot paths); arrays are compared as whole values.
 */
export function diffChanges(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  options: DiffOptions = {},
): FieldChange[] {
  const ignore = new Set([...IGNORED_FIELDS, ...(options.ignore ?? [])]);
  const pick = (obj: Record<string, unknown> | null | undefined): Record<string, unknown> => {
    const src = obj ?? {};
    const keys = options.fields ?? Object.keys(src);
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      if (!ignore.has(key) && key in src) out[key] = src[key];
    }
    return out;
  };

  const a = new Map<string, unknown>();
  const b = new Map<string, unknown>();
  flatten(normalise(pick(before)), "", a);
  flatten(normalise(pick(after)), "", b);
  a.delete("");
  b.delete("");

  const paths = [...new Set([...a.keys(), ...b.keys()])].sort();
  const changes: FieldChange[] = [];
  for (const field of paths) {
    const from = a.has(field) ? a.get(field) : null;
    const to = b.has(field) ? b.get(field) : null;
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    if (isSecretField(field)) {
      changes.push({ field, from: REDACTED, to: REDACTED });
    } else {
      changes.push({ field, from: from ?? null, to: to ?? null });
    }
  }
  return changes;
}
