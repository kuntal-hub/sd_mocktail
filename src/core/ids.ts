/**
 * Readable numbers people see (requirements §4.4, D-016). URLs and references use database IDs or tokens.
 * SD-ENQ-2026-0001, SD-BK-2026-0001, SD-QT-2026-0001-R2, SD-RC-…, SD-EX-…, SD-VP-…, SD-TS-…
 */

export const NUMBER_KINDS = ["ENQ", "BK", "QT", "RC", "EX", "VP", "TS"] as const;
export type NumberKind = (typeof NUMBER_KINDS)[number];

export const NUMBER_PREFIX = "SD";

export function isNumberKind(value: unknown): value is NumberKind {
  return typeof value === "string" && (NUMBER_KINDS as readonly string[]).includes(value);
}

export interface ReadableNumber {
  kind: NumberKind;
  year: number;
  seq: number;
  /** Quotation revisions only: SD-QT-2026-0001-R2. */
  revision?: number;
}

export function formatReadableNumber({ kind, year, seq, revision }: ReadableNumber): string {
  if (!isNumberKind(kind)) throw new RangeError(`unknown number kind ${String(kind)}`);
  if (!Number.isInteger(year) || year < 2000 || year > 9999) throw new RangeError("invalid year");
  if (!Number.isSafeInteger(seq) || seq < 1) throw new RangeError("sequence must start at 1");
  let out = `${NUMBER_PREFIX}-${kind}-${year}-${String(seq).padStart(4, "0")}`;
  if (revision !== undefined) {
    if (kind !== "QT") throw new RangeError("only quotations have revisions");
    if (!Number.isSafeInteger(revision) || revision < 1) throw new RangeError("invalid revision");
    out += `-R${revision}`;
  }
  return out;
}

const NUMBER_RE = /^SD-(ENQ|BK|QT|RC|EX|VP|TS)-(\d{4})-(\d{4,})(?:-R(\d+))?$/;

/** Parses a readable number, case-insensitively and ignoring surrounding spaces. Returns null if invalid. */
export function parseReadableNumber(input: string): ReadableNumber | null {
  const m = NUMBER_RE.exec(input.trim().toUpperCase());
  if (!m) return null;
  const kind = m[1] as NumberKind;
  const revision = m[4] === undefined ? undefined : Number(m[4]);
  if (revision !== undefined && (kind !== "QT" || revision < 1)) return null;
  const seq = Number(m[3]);
  if (seq < 1) return null;
  return { kind, year: Number(m[2]), seq, ...(revision === undefined ? {} : { revision }) };
}

/** Counter document key: `<businessId>:<kind>:<year>` (DATA-MODEL `counters`). */
export function counterKey(businessId: string, kind: NumberKind, year: number): string {
  if (!/^[a-f0-9]{24}$/i.test(businessId)) throw new RangeError("businessId must be an ObjectId hex string");
  return `${businessId.toLowerCase()}:${kind}:${year}`;
}
