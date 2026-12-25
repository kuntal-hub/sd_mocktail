import type { Types } from "mongoose";
import { SHARE_TOKEN, type ShareKind, type ShareState, shareState } from "@/core/share";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { ShareLink } from "./model";
import { hashShareToken } from "./token";

export interface OpenShare {
  kind: ShareKind;
  resourceId: Types.ObjectId;
}

/**
 * What a link leads to. Null for a wrong, expired or stopped link alike, so nobody learns whether an
 * address was ever right (SEC-02). It never records a visit: that is recordOpenedAction (D-048).
 */
export async function findShare(ctx: BusinessContext, token: unknown): Promise<OpenShare | null> {
  if (typeof token !== "string" || !SHARE_TOKEN.test(token)) return null;
  await connectDb();
  const row = await scoped(ShareLink, ctx).findOne({ tokenHash: hashShareToken(token) });
  return row && shareState(row) === "active" ? { kind: row.kind, resourceId: row.resourceId } : null;
}

export interface ShareLinkItem {
  id: string;
  state: ShareState;
  createdAt: string;
  expiresAt: string;
  openCount: number;
  lastOpenedAt: string | null;
}

/**
 * The links of one saved thing, newest first. The caller has checked that it belongs to the reader.
 * `maker` leaves only the links this person made, for things that two people may share (quotations).
 */
export async function listShareLinks(
  ctx: BusinessContext,
  kind: ShareKind,
  resourceId: Types.ObjectId,
  maker?: Types.ObjectId,
): Promise<ShareLinkItem[]> {
  await connectDb();
  const rows = await scoped(ShareLink, ctx).find({ kind, resourceId, ...(maker ? { createdBy: maker } : {}) }).sort({ createdAt: -1, _id: -1 }).limit(20);
  return rows.map((r) => ({
    id: r._id.toHexString(),
    state: shareState(r),
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
    openCount: r.openCount,
    lastOpenedAt: r.lastOpenedAt?.toISOString() ?? null,
  }));
}
