import { limits } from "@/config/limits";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { describeDevice } from "@/modules/users/device";
import { findPeople } from "@/modules/users/queries";
import { type AuditActorRole, type AuditCategory, AuditLog } from "./model";
import { type ReadableChange, readableChanges } from "./readable";

/** The audit log in parts the owner can recognise (ADM-04). "all" is everything except sign-ins. */
export const CHANGE_VIEWS = ["all", "settings", "people", "money", "content"] as const;
export type ChangeView = (typeof CHANGE_VIEWS)[number];
export type AuditView = ChangeView | "sign-ins";

const CATEGORIES: Record<Exclude<AuditView, "all">, AuditCategory[]> = {
  "sign-ins": ["auth"],
  settings: ["settings"],
  people: ["status", "approval", "block"],
  money: ["pricing", "payment", "refund", "void"],
  content: ["content", "export"],
};

/** Owner only: it names people and shows old and new values. */
export interface AuditItem {
  id: string;
  at: Date;
  action: string;
  who: string;
  role: AuditActorRole;
  device: string;
  entity: string;
  entityId: string | null;
  changes: ReadableChange[];
}

export async function listAudit(
  ctx: BusinessContext,
  { view, page }: { view: AuditView; page: number },
): Promise<{ items: AuditItem[]; totalPages: number }> {
  await connectDb();
  const size = limits.pagination.defaultPageSize;
  const where = { category: view === "all" ? { $ne: "auth" as const } : { $in: CATEGORIES[view] } };
  const log = scoped(AuditLog, ctx);
  const [rows, total] = await Promise.all([
    log.find(where).sort({ at: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    log.countDocuments(where),
  ]);
  const people = await findPeople(
    ctx,
    rows.flatMap((r) => r.actorUserId ?? []),
  );
  return {
    items: rows.map((r) => ({
      id: r._id.toHexString(),
      at: r.at,
      action: r.action,
      who: r.actorUserId ? (people.get(r.actorUserId.toHexString()) ?? "Removed account") : "The system",
      role: r.actorRole,
      device: describeDevice(r.userAgent),
      entity: r.entity,
      entityId: r.entityId ?? null,
      changes: readableChanges(r.changes),
    })),
    totalPages: Math.max(1, Math.ceil(total / size)),
  };
}

/** When something was last done, for example the last backup. */
export async function lastAudit(ctx: BusinessContext, action: string): Promise<Date | null> {
  await connectDb();
  const [row] = await scoped(AuditLog, ctx).find({ action }).sort({ at: -1 }).limit(1);
  return row?.at ?? null;
}
