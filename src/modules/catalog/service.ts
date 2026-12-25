import { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { ServiceZone } from "@/modules/pricing/model";
import { withNames } from "@/modules/pricing/log-names";
import { type MoveInput, orderWrites } from "@/modules/pricing/order";
import { archived, l10n, type OwnerContext, pick, recordPricingChange } from "@/modules/pricing/service";
import { freeSlug } from "@/modules/pricing/slug";
import { recordAudit } from "@/modules/system/service";
import { MAX_SERVICE_IMAGES, type ServiceStatus } from "./constants";
import { EventType, Service, ServiceCategory, ServicePricingRule } from "./model";
import type { CategoryInput, ServiceInput, ServicePriceInput } from "./schema";
import { SEED_ADD_ONS, SEED_CATEGORIES, SEED_EVENT_TYPES } from "./seed-data";

const logContent = (
  owner: OwnerContext,
  action: string,
  entity: string,
  entityId: string,
  change: { before?: Record<string, unknown> | null; after?: Record<string, unknown>; changes?: ReturnType<typeof archived> },
) => recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "content", action, entity, entityId, ...change });

/** The record this id names among the business's own, not archived ones; anything else is "not there" (SEC-02). */
const own = (owner: BusinessContext, id: string | Types.ObjectId) => ({ _id: id, businessId: owner.businessId, archivedAt: null });

// --- Categories and subcategories (SRV-01) ---

export async function saveCategory(owner: OwnerContext, input: CategoryInput): Promise<string> {
  const after = {
    name: l10n(input.nameEn, input.nameBn),
    summary: l10n(input.summaryEn, input.summaryBn),
    active: input.active,
  };
  return withTransaction(async () => {
    if (input.id) {
      const old = await ServiceCategory.findOne(own(owner, input.id)).lean();
      if (!old) throw notFound();
      await updateVersioned(ServiceCategory, owner, input.id, input.version, { $set: after });
      await logContent(owner, "service_category.changed", "serviceCategory", input.id, { before: pick(old, after), after });
      return input.id;
    }
    const parentId = input.parentId ? new Types.ObjectId(input.parentId) : null;
    if (parentId && !(await ServiceCategory.exists({ ...own(owner, parentId), parentId: null }))) throw notFound();
    const siblings = await ServiceCategory.find({ businessId: owner.businessId, parentId }, { order: 1 }).lean();
    const [row] = await ServiceCategory.create([
      {
        ...after,
        parentId,
        slug: await freeSlug(ServiceCategory, owner, input.nameEn),
        order: Math.max(-1, ...siblings.map((s) => s.order)) + 1,
        businessId: owner.businessId,
        createdBy: owner.userId,
      },
    ]);
    const id = row!._id.toHexString();
    await logContent(owner, "service_category.added", "serviceCategory", id, { after });
    return id;
  });
}

export async function moveCategory(owner: OwnerContext, input: MoveInput): Promise<void> {
  await withTransaction(async () => {
    const row = await ServiceCategory.findOne(own(owner, input.id)).lean();
    if (!row) throw notFound();
    const rows = await ServiceCategory.find({ businessId: owner.businessId, parentId: row.parentId ?? null, archivedAt: null })
      .sort({ order: 1, _id: 1 })
      .lean();
    await ServiceCategory.bulkWrite(orderWrites(rows, input));
  });
}

export async function moveService(owner: OwnerContext, input: MoveInput): Promise<void> {
  await withTransaction(async () => {
    const row = await Service.findOne(own(owner, input.id)).lean();
    if (!row) throw notFound();
    const rows = await Service.find({ businessId: owner.businessId, categoryId: row.categoryId, archivedAt: null })
      .sort({ order: 1, _id: 1 })
      .lean();
    await Service.bulkWrite(orderWrites(rows, input));
  });
}

/** Only an empty category can go, so no service disappears from the website by accident. */
export async function archiveCategory(owner: OwnerContext, id: string): Promise<void> {
  await withTransaction(async () => {
    // One after the other: a transaction cannot run two reads at the same time.
    const inUse =
      (await ServiceCategory.exists({ businessId: owner.businessId, parentId: id, archivedAt: null })) ??
      (await Service.exists({ businessId: owner.businessId, $or: [{ categoryId: id }, { subcategoryId: id }], archivedAt: null }));
    if (inUse) throw new AppError("VALIDATION", { messageKey: "pricing.errors.categoryInUse" });
    const row = await ServiceCategory.findOneAndUpdate(own(owner, id), {
      $set: { archivedAt: new Date(), active: false },
      $inc: { version: 1 },
    }).lean();
    if (!row) throw notFound();
    await logContent(owner, "service_category.archived", "serviceCategory", id, { changes: archived(row.name!.en) });
  });
}

export async function restoreCategory(owner: OwnerContext, id: string): Promise<void> {
  await withTransaction(async () => {
    const row = await ServiceCategory.findOneAndUpdate(
      { _id: id, businessId: owner.businessId, archivedAt: { $ne: null } },
      { $set: { archivedAt: null }, $inc: { version: 1 } },
    ).lean();
    if (!row) throw notFound();
    await logContent(owner, "service_category.restored", "serviceCategory", id, { changes: restored(row.name!.en) });
  });
}

const restored = (name: string) => [{ field: name, from: "archived", to: "in the list, hidden from the website" }];

// --- Services (SRV-02, SRV-07) ---

const LINKED = {
  categoryId: { model: ServiceCategory, as: "category" },
  subcategoryId: { model: ServiceCategory, as: "subcategory" },
  zoneIds: { model: ServiceZone, as: "areas" },
};

export async function saveService(owner: OwnerContext, input: ServiceInput): Promise<string> {
  const after = {
    categoryId: new Types.ObjectId(input.categoryId),
    subcategoryId: input.subcategoryId ? new Types.ObjectId(input.subcategoryId) : null,
    name: l10n(input.nameEn, input.nameBn),
    description: l10n(input.descriptionEn, input.descriptionBn, true),
    details: l10n(input.detailsEn, input.detailsBn, true),
    availabilityNote: l10n(input.availabilityEn, input.availabilityBn),
    includedItems: input.includedItems.map((i) => l10n(i.en, i.bn)),
    zoneIds: input.zoneIds.map((id) => new Types.ObjectId(id)),
    featured: input.featured,
    popular: input.popular,
    fulfilment: input.fulfilment,
  };
  return withTransaction(async () => {
    await checkPlaces(owner, after);
    if (input.id) {
      const old = await Service.findOne(own(owner, input.id)).lean();
      if (!old) throw notFound();
      await updateVersioned(Service, owner, input.id, input.version, { $set: after });
      await logContent(owner, "service.changed", "service", input.id, await withNames(owner, { before: pick(old, after), after }, LINKED));
      return input.id;
    }
    const [row] = await Service.create([
      {
        ...after,
        slug: await freeSlug(Service, owner, input.nameEn),
        status: "draft",
        order: await Service.countDocuments({ businessId: owner.businessId, categoryId: after.categoryId }),
        businessId: owner.businessId,
        createdBy: owner.userId,
      },
    ]);
    const id = row!._id.toHexString();
    await logContent(owner, "service.added", "service", id, await withNames(owner, { after }, LINKED));
    return id;
  });
}

/** Category, subcategory and areas must be this business's own and belong together. */
async function checkPlaces(
  owner: OwnerContext,
  s: { categoryId: Types.ObjectId; subcategoryId: Types.ObjectId | null; zoneIds: Types.ObjectId[] },
): Promise<void> {
  const wrong = (field: string) => new AppError("VALIDATION", { fieldErrors: { [field]: "validation.chooseOne" } });
  if (!(await ServiceCategory.exists({ ...own(owner, s.categoryId), parentId: null }))) throw wrong("categoryId");
  if (s.subcategoryId && !(await ServiceCategory.exists({ ...own(owner, s.subcategoryId), parentId: s.categoryId }))) {
    throw wrong("subcategoryId");
  }
  const zones = await ServiceZone.countDocuments({ businessId: owner.businessId, _id: { $in: s.zoneIds } });
  if (zones !== new Set(s.zoneIds.map(String)).size) throw wrong("zoneIds");
}

/**
 * Shows, hides or archives a service. Old bookings hold their own copy, so an archived service stays
 * in them unchanged; drafts that contain it get a notice (listServiceReplacements).
 */
export async function setServiceStatus(owner: OwnerContext, id: string, status: ServiceStatus): Promise<void> {
  await withTransaction(async () => {
    const row = await Service.findOneAndUpdate(
      { _id: id, businessId: owner.businessId },
      { $set: { status, archivedAt: status === "archived" ? new Date() : null }, $inc: { version: 1 } },
    ).lean();
    if (!row) throw notFound();
    await logContent(owner, `service.${status === "active" ? "shown" : status === "draft" ? "hidden" : "archived"}`, "service", id, {
      changes: [{ field: row.name!.en, from: row.status, to: status }],
    });
  });
}

const mediaOwner = (owner: OwnerContext): MediaOwner => ({
  businessId: owner.businessId,
  userId: owner.userId,
  ownerKind: "business",
  ownerId: owner.businessId,
});

export async function addServiceImage(owner: OwnerContext, serviceId: string, assetId: Types.ObjectId): Promise<void> {
  if (!(await Service.exists(own(owner, serviceId)))) throw notFound();
  const asset = await finishUpload(mediaOwner(owner), assetId, "service");
  const { matchedCount } = await Service.updateOne(
    { ...own(owner, serviceId), [`imageAssetIds.${MAX_SERVICE_IMAGES - 1}`]: { $exists: false } },
    { $push: { imageAssetIds: asset._id }, $inc: { version: 1 } },
  );
  if (matchedCount > 0) return;
  await removeAsset(mediaOwner(owner), asset._id);
  throw new AppError("VALIDATION", { messageKey: "validation.tooLarge" });
}

/** The first picture is the one in lists. */
export async function makeMainServiceImage(owner: OwnerContext, serviceId: string, assetId: Types.ObjectId): Promise<void> {
  await withTransaction(async () => {
    const filter = { ...own(owner, serviceId), imageAssetIds: assetId };
    const { matchedCount } = await Service.updateOne(filter, { $pull: { imageAssetIds: assetId } });
    if (matchedCount === 0) throw notFound();
    await Service.updateOne(own(owner, serviceId), {
      $push: { imageAssetIds: { $each: [assetId], $position: 0 } },
      $inc: { version: 1 },
    });
  });
}

export async function removeServiceImage(owner: OwnerContext, serviceId: string, assetId: Types.ObjectId): Promise<void> {
  const { matchedCount } = await Service.updateOne(
    { ...own(owner, serviceId), imageAssetIds: assetId },
    { $pull: { imageAssetIds: assetId }, $inc: { version: 1 } },
  );
  if (matchedCount === 0) throw notFound();
  await removeAsset(mediaOwner(owner), assetId);
}

// --- Prices of a service (SRV-04 to SRV-06) ---

export async function saveServicePrice(owner: OwnerContext, input: ServicePriceInput): Promise<string> {
  const { costPaise, ...rule } = input.rule;
  return withTransaction(async () => {
    const service = await Service.findOne(own(owner, input.serviceId)).lean();
    if (!service) throw notFound();
    const mine = { businessId: owner.businessId, serviceId: service._id, archivedAt: null };
    const main = await ServicePricingRule.findOne({ ...mine, isDefault: true }).lean();
    const wasMain = main !== null && main._id.toHexString() === input.id;
    if (wasMain && input.kind !== "main") {
      throw new AppError("VALIDATION", { fieldErrors: { kind: "pricing.errors.defaultNeeded" } });
    }
    const after = {
      ...rule,
      name: l10n(input.nameEn, input.nameBn),
      unitLabel: l10n(input.unitEn, input.unitBn),
      additionalChargesPaise: input.additional,
      additionalChargesLabel: l10n(input.additionalLabelEn, input.additionalLabelBn),
      internalCostPaise: costPaise,
      vendorRatePaise: input.vendorRate,
      validFrom: input.validFrom,
      validTo: input.validTo,
      active: input.active,
      // A service always has one main price: the first one becomes it.
      isDefault: input.kind === "main" || (!main && input.kind === "other"),
      isOption: input.kind === "option",
    };
    if (after.isDefault && main && !wasMain) {
      await ServicePricingRule.updateOne({ _id: main._id }, { $set: { isDefault: false }, $inc: { version: 1 } });
    }
    let id = input.id;
    let before: Record<string, unknown> | null = null;
    if (id) {
      const old = await ServicePricingRule.findOne({ ...mine, _id: id }).lean();
      if (!old) throw notFound();
      before = pick(old, after);
      await updateVersioned(ServicePricingRule, owner, id, input.version, { $set: after });
    } else {
      const [row] = await ServicePricingRule.create([
        { ...after, serviceId: service._id, businessId: owner.businessId, createdBy: owner.userId },
      ]);
      id = row!._id.toHexString();
    }
    await recordPricingChange(owner, {
      action: before ? "service_price.changed" : "service_price.added",
      entity: "service",
      entityId: input.serviceId,
      before,
      after,
    });
    return id;
  });
}

export async function archiveServicePrice(owner: OwnerContext, id: string): Promise<void> {
  await withTransaction(async () => {
    const row = await ServicePricingRule.findOne(own(owner, id)).lean();
    if (!row) throw notFound();
    const others = { businessId: owner.businessId, serviceId: row.serviceId, archivedAt: null, _id: { $ne: row._id } };
    if (row.isDefault && (await ServicePricingRule.exists({ ...others, isOption: false }))) {
      throw new AppError("VALIDATION", { messageKey: "pricing.errors.defaultNeeded" });
    }
    await ServicePricingRule.updateOne(
      { _id: row._id },
      { $set: { archivedAt: new Date(), active: false, isDefault: false }, $inc: { version: 1 } },
    );
    const service = await Service.findById(row.serviceId).lean();
    await recordPricingChange(owner, {
      action: "service_price.archived",
      entity: "service",
      entityId: row.serviceId.toHexString(),
      changes: archived(`${service?.name?.en ?? ""} ${row.name.en}`.trim()),
    });
  });
}

/**
 * Adds the starting categories, event types and add-on services that are not there yet. A row that
 * exists is left exactly as it is, also when the owner renamed, hid or archived it.
 */
export async function seedCatalog(ctx: BusinessContext): Promise<number> {
  const { businessId } = ctx;
  // On an empty database the unique indexes come first: they make a second run safe.
  await Promise.all([ServiceCategory.init(), EventType.init(), Service.init(), ServicePricingRule.init()]);
  return withTransaction(async () => {
    const categories = await ServiceCategory.bulkWrite(
      SEED_CATEGORIES.map((c, order) => ({
        updateOne: {
          filter: { businessId, slug: c.slug },
          update: {
            $setOnInsert: { name: { en: c.en, bn: c.bn }, summary: c.summary, illustrationKey: c.slug, order, active: true },
          },
          upsert: true,
        },
      })),
    );
    const eventTypes = await EventType.bulkWrite(
      SEED_EVENT_TYPES.map((e, order) => ({
        updateOne: {
          filter: { businessId, slug: e.slug },
          update: { $setOnInsert: { name: { en: e.en, bn: e.bn }, illustrationKey: e.slug, order, active: true } },
          upsert: true,
        },
      })),
    );
    const rows = await ServiceCategory.find({ businessId, slug: { $in: SEED_ADD_ONS.map((a) => a.category) } }).lean();
    const idOf = new Map(rows.map((r) => [r.slug, r._id]));
    const services = await Service.bulkWrite(
      SEED_ADD_ONS.map((a, order) => ({
        updateOne: {
          filter: { businessId, slug: a.slug },
          update: {
            $setOnInsert: {
              categoryId: idOf.get(a.category)!,
              name: { en: a.en, bn: a.bn },
              isAddOn: true,
              addOnKind: a.kind,
              status: "active" as const,
              order,
            },
          },
          upsert: true,
        },
      })),
    );
    return categories.upsertedCount + eventTypes.upsertedCount + services.upsertedCount;
  });
}
