import { connectDb } from "@/lib/db/mongoose";
import { scoped } from "@/lib/db/scoped";
import { type Text2, text2 } from "@/modules/catalog/dto";
import type { DraftRecord, SavedPrice } from "@/modules/menus/draft";
import { priceOut } from "@/modules/menus/draft-server";
import type { CustomerContext } from "@/modules/menus/queries";
import type { PackageCopy } from "@/modules/packages/base";
import { copyOf } from "@/modules/packages/copy";
import { Package } from "@/modules/packages/model";
import type { EventKind } from "./constants";
import { EventPlan, type EventPlanDoc } from "./model";
import { planOf } from "./plan";

/* A customer's own drafts. Every read names the customer (SEC-02). */

const own = (customer: CustomerContext) => ({ customerId: customer.customerId, status: "draft" as const });

export interface PlanRow {
  id: string;
  kind: EventKind;
  name: string;
  /** The package it was made from */
  packageName: Text2 | null;
  guests: number;
  eventDate: string | null;
  price: SavedPrice | null;
  /** ISO time of the last change */
  changedAt: string;
}

export async function listPlanDrafts(customer: CustomerContext): Promise<PlanRow[]> {
  await connectDb();
  const rows = await scoped(EventPlan, customer).find(own(customer)).sort({ updatedAt: -1 });
  const packages = await scoped(Package, customer, { includeArchived: true }).find({ _id: { $in: rows.flatMap((r) => r.package?.packageId ?? []) } });
  return rows.map((r) => {
    const from = r.package && packages.find((p) => p._id.equals(r.package!.packageId));
    return {
      id: r._id.toHexString(),
      kind: r.kind,
      name: r.title,
      packageName: from ? text2(from.name) : null,
      guests: r.details.guestCount,
      eventDate: r.details.eventDate,
      price: priceOut(r.lastPrice),
      changedAt: r.updatedAt.toISOString(),
    };
  });
}

async function findDraft(customer: CustomerContext, id: string, kind: EventKind): Promise<EventPlanDoc | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  await connectDb();
  return scoped(EventPlan, customer).findOne({ ...own(customer), _id: id, kind });
}

const record = (row: EventPlanDoc): DraftRecord => ({
  id: row._id.toHexString(),
  version: row.version,
  clientRev: row.clientRev,
  draft: planOf(row),
  price: priceOut(row.lastPrice),
});

export async function getCateringDraft(customer: CustomerContext, id: string): Promise<DraftRecord | null> {
  const row = await findDraft(customer, id, "catering");
  return row && record(row);
}

export interface PackageDraft {
  record: DraftRecord;
  packageName: Text2;
  /** The customer's own copy: rules and base price as they were when it was made */
  copy: PackageCopy;
  /** PKG-06 */
  news: "none" | "updated" | "gone";
}

export async function getPackageDraft(customer: CustomerContext, id: string): Promise<PackageDraft | null> {
  const row = await findDraft(customer, id, "package");
  if (!row?.package) return null;
  const { packageId, packageRevision, keptRevision, copy } = row.package;
  const template = await scoped(Package, customer, { includeArchived: true }).findById(packageId);
  const updated = template !== null && template.revision > Math.max(packageRevision, keptRevision);
  return {
    record: record(row),
    packageName: text2(template?.name),
    copy: await copyOf(customer, packageId.toHexString(), copy),
    news: template?.status !== "active" ? "gone" : updated ? "updated" : "none",
  };
}
