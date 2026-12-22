import { createHash } from "node:crypto";
import type { Types } from "mongoose";
import { diffChanges, type FieldChange } from "@/core/audit";
import { kolkataYear } from "@/core/dates";
import { AppError } from "@/core/errors";
import { counterKey, formatReadableNumber, type NumberKind } from "@/core/ids";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import {
  type AuditActorRole,
  type AuditCategory,
  AuditLog,
  Counter,
  IdempotencyKey,
} from "./model";

// ---------------------------------------------------------------------------------------------
// Readable numbers (ID-01, ID-02)
// ---------------------------------------------------------------------------------------------

export interface IssuedNumber {
  number: string;
  kind: NumberKind;
  year: number;
  seq: number;
}

/**
 * Issues the next readable number, e.g. SD-BK-2026-0007. Call it inside the caller's
 * withTransaction(): if the transaction aborts, the increment is rolled back with it, so a number is
 * only ever used by a saved record and is never given to two records.
 */
export async function issueNumber(
  ctx: BusinessContext,
  kind: NumberKind,
  now: Date = new Date(),
): Promise<IssuedNumber> {
  await connectDb();
  const year = kolkataYear(now);
  const key = counterKey(ctx.businessId.toHexString(), kind, year);
  const doc = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: false },
  ).lean();
  if (!doc) throw new Error("counter update returned nothing");
  return { number: formatReadableNumber({ kind, year, seq: doc.seq }), kind, year, seq: doc.seq };
}

// ---------------------------------------------------------------------------------------------
// Idempotency (IMP-15): a repeated submission returns the first result instead of a duplicate.
// ---------------------------------------------------------------------------------------------

export interface IdempotencyRequest {
  scope: string;
  key: string;
  userId?: Types.ObjectId | null;
}

export interface IdempotentOutcome {
  resultRef: string;
  replayed: boolean;
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 11000;
}

/**
 * Runs `fn` once per (scope, key). Call it inside withTransaction() together with the writes `fn`
 * makes: if anything fails, the claim is rolled back and the person can try again.
 * - first call: claims the key, runs fn, stores its result reference;
 * - repeat after success: returns the stored reference without running fn (replayed: true);
 * - repeat while the first is still running: DUPLICATE.
 */
export async function runIdempotent(
  ctx: BusinessContext,
  request: IdempotencyRequest,
  fn: () => Promise<string>,
): Promise<IdempotentOutcome> {
  await connectDb();
  const where = { businessId: ctx.businessId, scope: request.scope, key: request.key };
  const existing = await IdempotencyKey.findOne(where).lean();
  if (existing) {
    if (existing.status === "done" && existing.resultRef) {
      return { resultRef: existing.resultRef, replayed: true };
    }
    throw new AppError("DUPLICATE");
  }
  try {
    await IdempotencyKey.create([{ ...where, userId: request.userId ?? null, status: "pending" }]);
  } catch (error) {
    if (isDuplicateKeyError(error)) throw new AppError("DUPLICATE");
    throw error;
  }
  const resultRef = await fn();
  await IdempotencyKey.updateOne(where, { $set: { status: "done", resultRef } });
  return { resultRef, replayed: false };
}

// ---------------------------------------------------------------------------------------------
// Audit log (SEC-09)
// ---------------------------------------------------------------------------------------------

export interface AuditEntry {
  actorUserId?: Types.ObjectId | null;
  actorRole: AuditActorRole;
  category: AuditCategory;
  action: string;
  entity: string;
  entityId?: string | null;
  /** Either pass the changes, or `before` and `after` snapshots to diff (changed fields only). */
  changes?: FieldChange[];
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
}

/** IPs are stored as a salted hash, never in plain text. */
export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

export async function recordAudit(
  ctx: BusinessContext,
  entry: AuditEntry,
  options: { ipSalt?: string } = {},
): Promise<void> {
  await connectDb();
  const changes = entry.changes ?? diffChanges(entry.before ?? null, entry.after ?? null);
  await AuditLog.create([
    {
      businessId: ctx.businessId,
      actorUserId: entry.actorUserId ?? null,
      actorRole: entry.actorRole,
      category: entry.category,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      changes,
      ipHash: entry.ip && options.ipSalt ? hashIp(entry.ip, options.ipSalt) : null,
      userAgent: entry.userAgent ? entry.userAgent.slice(0, 200) : null,
      at: new Date(),
    },
  ]);
}
