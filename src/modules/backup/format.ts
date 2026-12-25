import { isSecretField } from "@/core/audit";
import { mongoose } from "@/lib/db/mongoose";

/**
 * The backup file: one JSON value per line, so a large one never has to fit in memory.
 *   first line   {"format":"sd-mocktail-backup","version":1,"kind":...,"createdAt":...}
 *   each record  {"c":"<collection>","d":{...}}   (Extended JSON, so ids and dates keep their type)
 *   last line    {"end":true,"counts":{"<collection>":<records>}}
 * Without its last line a file was cut short, and it is refused.
 */
const { EJSON } = mongoose.mongo.BSON;

const FORMAT = "sd-mocktail-backup";
const VERSION = 1;

/**
 * "full": everything, sign-in data included; made by `pnpm backup` on the server.
 * "download": for the owner's computer, without passwords, two-step secrets or private links.
 */
export type BackupKind = "full" | "download";

/** Short-lived data that is never worth keeping, and would sign old devices in again. */
export const TEMPORARY_COLLECTIONS: ReadonlySet<string> = new Set([
  "sessions",
  "verifications",
  "rateLimits",
  "idempotencyKeys",
  "pendingRegistrations",
]);
const SECRET_COLLECTIONS: ReadonlySet<string> = new Set(["accounts", "twoFactors", "shareLinks"]);

export function belongsInBackup(collection: string, kind: BackupKind): boolean {
  if (collection.startsWith("system.") || TEMPORARY_COLLECTIONS.has(collection)) return false;
  return kind === "full" || !SECRET_COLLECTIONS.has(collection);
}

/** A copy without any field that holds a password, secret, token or hash of one, at any depth. */
export function withoutSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutSecrets);
  if (typeof value !== "object" || value === null || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => name === "contentHash" || !isSecretField(name))
      .map(([name, v]) => [name, withoutSecrets(v)]),
  );
}

export const headerLine = (kind: BackupKind, createdAt: Date): string =>
  `${JSON.stringify({ format: FORMAT, version: VERSION, kind, createdAt: createdAt.toISOString() })}\n`;

export const recordLine = (collection: string, doc: object): string =>
  `${EJSON.stringify({ c: collection, d: doc }, { relaxed: false })}\n`;

export const endLine = (counts: Record<string, number>): string => `${JSON.stringify({ end: true, counts })}\n`;

/** A file that is not a whole, readable backup. Nothing has been changed when this is thrown. */
export class BackupFileError extends Error {
  constructor(message: string, line?: number) {
    super(line ? `Line ${line}: ${message}` : message);
    this.name = "BackupFileError";
  }
}

export interface BackupRecord {
  collection: string;
  doc: Record<string, unknown>;
}

export interface BackupInfo {
  kind: BackupKind;
  createdAt: string;
  counts: Record<string, number>;
}

/** Reads a whole backup and gives each record to `onRecord`. Refuses anything doubtful. */
export async function readBackup(
  lines: AsyncIterable<string>,
  onRecord: (record: BackupRecord) => Promise<void> | void = () => {},
): Promise<BackupInfo> {
  let header: Omit<BackupInfo, "counts"> | null = null;
  let end: Record<string, unknown> | null = null;
  const counts: Record<string, number> = {};
  let n = 0;
  for await (const text of lines) {
    n += 1;
    if (text.trim() === "") continue;
    if (end) throw new BackupFileError("there is something after the end of the backup.", n);
    const value = parse(text, n);
    if (!header) {
      header = readHeader(value);
      continue;
    }
    if (value.end === true) {
      end = (value.counts ?? {}) as Record<string, unknown>;
      continue;
    }
    const { c: collection, d: doc } = value;
    if (typeof collection !== "string" || !/^[A-Za-z][\w-]{0,99}$/.test(collection)) {
      throw new BackupFileError("this is not a record.", n);
    }
    if (typeof doc !== "object" || doc === null || !("_id" in doc)) {
      throw new BackupFileError("this record has no id.", n);
    }
    if (!belongsInBackup(collection, header.kind)) {
      throw new BackupFileError(`"${collection}" does not belong in this backup.`, n);
    }
    counts[collection] = (counts[collection] ?? 0) + 1;
    await onRecord({ collection, doc: doc as Record<string, unknown> });
  }
  if (!header) throw new BackupFileError("This file is empty.");
  if (!end) throw new BackupFileError("This backup was cut short: its last line is missing.");
  for (const name of new Set([...Object.keys(end), ...Object.keys(counts)])) {
    const [expected, found] = [Number(end[name] ?? 0), counts[name] ?? 0];
    if (expected !== found) {
      throw new BackupFileError(`This backup is damaged: it should hold ${expected} "${name}" records, not ${found}.`);
    }
  }
  return { ...header, counts };
}

function parse(text: string, line: number): Record<string, unknown> {
  try {
    const value: unknown = EJSON.parse(text, { relaxed: false });
    if (typeof value === "object" && value !== null) return value as Record<string, unknown>;
  } catch {
    // Falls through to the same message.
  }
  throw new BackupFileError("this is not a backup made by this app.", line);
}

function readHeader(value: Record<string, unknown>): Omit<BackupInfo, "counts"> {
  if (value.format !== FORMAT) throw new BackupFileError("this is not a backup made by this app.", 1);
  if (Number(value.version) !== VERSION) {
    throw new BackupFileError("this backup was made by another version of the app.", 1);
  }
  if (value.kind !== "full" && value.kind !== "download") {
    throw new BackupFileError("the kind of backup is unknown.", 1);
  }
  return { kind: value.kind, createdAt: String(value.createdAt) };
}
