import type { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { MAX_SHARE_LINKS, SHARE_TOKEN, type ShareDays, type ShareKind } from "@/core/share";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { ShareLink } from "./model";
import { hashShareToken, newShareToken } from "./token";

type Sharer = BusinessContext & { userId: Types.ObjectId };
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Makes a link. The caller has already checked that this person may share the resource. The address is
 * returned this once and cannot be shown again, because only its hash is kept.
 */
export async function createShareLink(
  sharer: Sharer,
  input: { kind: ShareKind; resourceId: Types.ObjectId; days: ShareDays },
): Promise<{ token: string; expiresAt: Date }> {
  await connectDb();
  const { kind, resourceId } = input;
  const working = { businessId: sharer.businessId, kind, resourceId, revokedAt: null, expiresAt: { $gt: new Date() } };
  if ((await ShareLink.countDocuments(working)) >= MAX_SHARE_LINKS) {
    throw new AppError("QUOTA_EXCEEDED", { messageKey: "share.full" });
  }
  const token = newShareToken();
  const expiresAt = new Date(Date.now() + input.days * DAY_MS);
  await ShareLink.create([
    {
      businessId: sharer.businessId,
      createdBy: sharer.userId,
      tokenHash: hashShareToken(token),
      kind,
      resourceId,
      expiresAt,
    },
  ]);
  return { token, expiresAt };
}

/** Only the person who made a link can stop it; it stops at once and for good. */
export async function revokeShareLink(sharer: Sharer, id: Types.ObjectId): Promise<void> {
  await connectDb();
  const result = await ShareLink.updateOne(
    { _id: id, businessId: sharer.businessId, createdBy: sharer.userId, revokedAt: null },
    { $set: { revokedAt: new Date() }, $inc: { version: 1 } },
  );
  if (result.matchedCount === 0) throw notFound();
}

/** Counts one real visit. A link that does not work, or its own maker looking at it, counts nothing. */
export async function recordShareOpened(ctx: BusinessContext, token: string, viewer: Types.ObjectId | null): Promise<void> {
  if (!SHARE_TOKEN.test(token)) return;
  await connectDb();
  const now = new Date();
  await ShareLink.updateOne(
    {
      businessId: ctx.businessId,
      tokenHash: hashShareToken(token),
      revokedAt: null,
      expiresAt: { $gt: now },
      ...(viewer ? { createdBy: { $ne: viewer } } : {}),
    },
    { $inc: { openCount: 1 }, $set: { lastOpenedAt: now } },
  );
}

/** For the daily job: links that stopped working more than a month ago are of no use to anyone. */
export async function cleanShareLinks(ctx: BusinessContext, now = new Date()): Promise<number> {
  await connectDb();
  const before = new Date(now.getTime() - 30 * DAY_MS);
  const result = await ShareLink.deleteMany({ businessId: ctx.businessId, $or: [{ expiresAt: { $lt: before } }, { revokedAt: { $ne: null, $lt: before } }] });
  return result.deletedCount;
}

/** When the shared thing itself is removed. Works inside the caller's transaction. */
export async function forgetShareLinks(ctx: BusinessContext, kind: ShareKind, resourceIds: Types.ObjectId[]): Promise<void> {
  if (resourceIds.length === 0) return;
  await ShareLink.deleteMany({ businessId: ctx.businessId, kind, resourceId: { $in: resourceIds } });
}
