import type { Types } from "mongoose";
import { budgetLimit } from "@/core/event-budget";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { listEventTypes, listPublicServices } from "@/modules/catalog/queries";
import type { DraftRecord, SavedPrice } from "@/modules/menus/draft";
import { priceOut } from "@/modules/menus/draft-server";
import { type CustomerContext, menuWords, type MenuWords } from "@/modules/menus/queries";
import type { PackageCopy } from "@/modules/packages/base";
import { copyOf } from "@/modules/packages/copy";
import { Package } from "@/modules/packages/model";
import { Theme } from "@/modules/themes/model";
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
  /** The most the customer wants to spend; null while they have not said */
  budgetPaise: number | null;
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
      budgetPaise: budgetLimit(planOf(r).budget, r.details.guestCount),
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

/** The event builder's own drafts, and drafts of one service. */
export async function getEventDraft(customer: CustomerContext, id: string): Promise<DraftRecord | null> {
  const row = await findDraft(customer, id, "wizard");
  return row && record(row);
}
export async function getServiceDraft(customer: CustomerContext, id: string): Promise<DraftRecord | null> {
  const row = await findDraft(customer, id, "single_service");
  return row && record(row);
}

/** A request this customer has sent from a builder, by the number they were given. */
export async function findMyRequest(customer: CustomerContext, enquiryNumber: string): Promise<{ number: string; bookingId: string } | null> {
  await connectDb();
  const row = await scoped(EventPlan, customer).findOne({ customerId: customer.customerId, enquiryNumber });
  return row?.bookingId ? { number: enquiryNumber, bookingId: row.bookingId.toHexString() } : null;
}

export interface EventToChooseFor {
  id: string;
  name: string;
  eventDate: string | null;
  vendorIds: string[];
}

/** The customer's own event a vendor is being chosen for (CMP-04); null when it was sent or is not theirs. */
export async function findEventToChooseFor(customer: CustomerContext, id: string): Promise<EventToChooseFor | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  await connectDb();
  const row = await scoped(EventPlan, customer).findOne({ ...own(customer), _id: id });
  return row && { id: row._id.toHexString(), name: row.title, eventDate: row.details.eventDate, vendorIds: row.preferredVendorIds.map((v) => v.toHexString()) };
}

/** The booking a plan has become, for the address of a draft that was sent. */
export async function findSentPlan(customer: CustomerContext, id: string): Promise<string | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  await connectDb();
  const row = await scoped(EventPlan, customer).findOne({ _id: id, customerId: customer.customerId, status: { $in: ["submitted", "booked"] } });
  return row?.bookingId?.toHexString() ?? null;
}

/** What someone with a private link reads: the plan itself, and nothing about price, budget, notes or person. */
export interface SharedEventView {
  name: string;
  eventType: Text2 | null;
  eventDate: string | null;
  startTime: string;
  endTime: string;
  place: string;
  guests: number;
  theme: Text2 | null;
  services: Text2[];
  menu: MenuWords[];
}

/** The caller has found the id behind a working link (modules/shares). Null when the plan was deleted. */
export async function getSharedEvent(ctx: BusinessContext, id: Types.ObjectId): Promise<SharedEventView | null> {
  await connectDb();
  const row = await scoped(EventPlan, ctx).findOne({ _id: id, status: { $ne: "archived" } });
  if (!row) return null;
  const draft = planOf(row);
  const [eventTypes, services, theme, menu] = await Promise.all([
    listEventTypes(ctx),
    listPublicServices(ctx),
    draft.themeId ? scoped(Theme, ctx, { includeArchived: true }).findById(draft.themeId) : null,
    draft.catering === "none" ? [] : menuWords(ctx, draft.sections, "served"),
  ]);
  return {
    name: draft.name,
    eventType: eventTypes.find((e) => e.id === draft.eventTypeId)?.name ?? null,
    eventDate: draft.eventDate || null,
    startTime: draft.startTime,
    endTime: draft.endTime,
    place: [draft.venue, draft.place].filter(Boolean).join(", "),
    guests: draft.guests,
    theme: theme && text2(theme.name),
    services: draft.services.flatMap((mine) => services.find((s) => s.id === mine.serviceId)?.name ?? []),
    menu: menu.filter((s) => s.places.length > 0),
  };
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
