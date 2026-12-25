import { Types } from "mongoose";
import type { FieldChange } from "@/core/audit";
import { conflict, notFound } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText } from "@/lib/sanitize";
import { Business, Settings } from "@/modules/business/model";
import { EventType } from "@/modules/catalog/model";
import { recordAudit } from "@/modules/system/service";
import { withNames } from "./log-names";
import { Discount, ServiceZone } from "./model";
import type { DiscountInput, TaxInput, ZoneInput } from "./schema";
import { freeSlug } from "./slug";

export type OwnerContext = BusinessContext & { userId: Types.ObjectId };

export const l10n = (en: string, bn: string, multiline = false) => ({
  en: cleanText(en, { multiline }),
  bn: cleanText(bn, { multiline }),
});

/**
 * Every change to a price goes through here, inside the transaction that makes it: it raises the
 * pricing revision, so results can be traced to the prices they used (D-017), and keeps the old values
 * in the audit log.
 */
export async function recordPricingChange(
  owner: OwnerContext,
  change: {
    action: string;
    entity: string;
    entityId: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    changes?: FieldChange[];
  },
): Promise<void> {
  await Business.updateOne({ _id: owner.businessId }, { $inc: { pricingRevision: 1 } });
  await recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "pricing", ...change });
}

/** The stored values of the fields that were just written, for the audit log. */
export const pick = (row: object, keys: object): Record<string, unknown> =>
  Object.fromEntries(Object.keys(keys).map((key) => [key, (row as Record<string, unknown>)[key] ?? null]));

export async function saveDiscount(owner: OwnerContext, input: DiscountInput): Promise<string> {
  const after = {
    name: l10n(input.nameEn, input.nameBn),
    kind: input.kind,
    valueBp: input.valueBp,
    valuePaise: input.valuePaise,
    capPaise: input.cap,
    minOrderPaise: input.minOrder,
    validFrom: input.validFrom,
    validTo: input.validTo,
    eventTypeIds: input.eventTypeIds.map((id) => new Types.ObjectId(id)),
    active: input.active,
  };
  return withTransaction(async () => {
    const { id, before } = await upsert(owner, Discount, input, after, { automatic: true });
    await recordPricingChange(owner, {
      action: input.id ? "discount.changed" : "discount.added",
      entity: "discount",
      entityId: id,
      ...(await withNames(owner, { before, after }, { eventTypeIds: { model: EventType, as: "eventTypes" } })),
    });
    return id;
  });
}

export async function saveZone(owner: OwnerContext, input: ZoneInput): Promise<string> {
  const after = {
    name: l10n(input.nameEn, input.nameBn),
    localities: input.localities.map((l) => l10n(l.en, l.bn)),
    pinCodes: input.pinCodes,
    // "On request" needs no rule: a zone without one makes only the transport line on request (§9.4).
    transportRule: input.transport.type === "ON_REQUEST" ? null : input.transport,
    showPublicly: input.showPublicly,
    active: input.active,
  };
  return withTransaction(async () => {
    const created = input.id
      ? {}
      : {
          slug: await freeSlug(ServiceZone, owner, input.nameEn),
          order: await ServiceZone.countDocuments({ businessId: owner.businessId }),
        };
    const { id, before } = await upsert(owner, ServiceZone, input, after, created);
    await recordPricingChange(owner, {
      action: input.id ? "service_area.changed" : "service_area.added",
      entity: "serviceZone",
      entityId: id,
      before,
      after,
    });
    return id;
  });
}

/** Changes the record with this id, or adds one when the id is "". Returns the old values of what was set. */
async function upsert(
  owner: OwnerContext,
  model: typeof Discount | typeof ServiceZone,
  input: { id: string; version: number },
  set: object,
  onCreate: object,
): Promise<{ id: string; before: Record<string, unknown> | null }> {
  // Both collections share the base fields; Mongoose cannot type a call on a union of models.
  const m = model as typeof Discount;
  if (!input.id) {
    const [row] = await m.create([{ ...onCreate, ...set, businessId: owner.businessId, createdBy: owner.userId }]);
    return { id: row!._id.toHexString(), before: null };
  }
  const old = await m.findOne({ _id: input.id, businessId: owner.businessId, archivedAt: null }).lean();
  if (!old) throw notFound();
  await updateVersioned(m, owner, input.id, input.version, { $set: set });
  return { id: input.id, before: pick(old, set) };
}

/** Archived offers and areas disappear from every list; old quotations keep their own copy (§19.3). */
export async function archiveDiscount(owner: OwnerContext, id: string): Promise<void> {
  await withTransaction(async () => {
    const row = await Discount.findOneAndUpdate(
      { _id: id, businessId: owner.businessId, archivedAt: null },
      { $set: { archivedAt: new Date(), active: false }, $inc: { version: 1 } },
    ).lean();
    if (!row) throw notFound();
    await recordPricingChange(owner, { action: "discount.archived", entity: "discount", entityId: id, changes: archived(row.name.en) });
  });
}

export async function archiveZone(owner: OwnerContext, id: string): Promise<void> {
  await withTransaction(async () => {
    const row = await ServiceZone.findOneAndUpdate(
      { _id: id, businessId: owner.businessId, archivedAt: null },
      { $set: { archivedAt: new Date(), active: false, showPublicly: false }, $inc: { version: 1 } },
    ).lean();
    if (!row) throw notFound();
    await recordPricingChange(owner, { action: "service_area.archived", entity: "serviceZone", entityId: id, changes: archived(row.name.en) });
  });
}

/** "Mandap: in use → archived", so the log still says what it was about. */
export const archived = (name: string): FieldChange[] => [{ field: name, from: "in use", to: "archived" }];

export async function saveTax(owner: OwnerContext, input: TaxInput): Promise<void> {
  const tax = {
    enabled: input.enabled,
    rateBp: input.rateBp,
    pricesIncludeTax: input.pricesIncludeTax,
    label: l10n(input.labelEn, input.labelBn),
  };
  await withTransaction(async () => {
    const row = await Settings.findOneAndUpdate(
      { businessId: owner.businessId, version: input.version },
      { $set: { tax }, $inc: { version: 1 } },
      { returnDocument: "before", runValidators: true },
    ).lean();
    if (!row) throw conflict();
    await recordPricingChange(owner, {
      action: "tax.changed",
      entity: "settings",
      entityId: owner.businessId.toHexString(),
      before: pick(row.tax ?? {}, tax),
      after: tax,
    });
  });
}
