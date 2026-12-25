import { Types } from "mongoose";
import { AppError, notFound } from "@/core/errors";
import { packageOffset } from "@/core/pricing";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { EventType, Service, ServicePricingRule } from "@/modules/catalog/model";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { sectionsFromForm } from "@/modules/menus/form-sections";
import { MenuTemplate } from "@/modules/menus/model";
import { SEED_MENU } from "@/modules/menus/seed-data";
import { asText, dishNames } from "@/modules/menus/service";
import { withNames } from "@/modules/pricing/log-names";
import { Discount } from "@/modules/pricing/model";
import { getPricingConfig } from "@/modules/pricing/queries";
import { l10n, type OwnerContext, pick, recordPricingChange } from "@/modules/pricing/service";
import { freeSlug, slugify } from "@/modules/pricing/slug";
import { draftCatering } from "@/modules/menus/draft";
import { baseOf, pricedParts } from "./copy";
import { MAX_PACKAGE_IMAGES, type PackageStatus } from "./constants";
import { type BaseSet, Package, type PackageDoc } from "./model";
import type { PackageInput } from "./schema";
import { SEED_CATERING_BASE } from "./seed-data";

const own = (owner: BusinessContext, id: string) => ({ _id: id, businessId: owner.businessId, archivedAt: null });
const oid = (id: string) => new Types.ObjectId(id);

export async function savePackage(owner: OwnerContext, input: PackageInput): Promise<string> {
  const baseSet: BaseSet = {
    cateringType: input.cateringType,
    guestCount: input.guests,
    menu: { sections: sectionsFromForm(input.sections) },
    components: input.components,
    services: input.services.map((s) => ({ serviceId: oid(s.serviceId), ruleId: s.ruleId ? oid(s.ruleId) : null, qty: s.qty, required: s.required })),
  };
  const offset = await offsetFor(owner, baseSet, input.specialPerPlate);
  const after = {
    name: l10n(input.nameEn, input.nameBn),
    description: l10n(input.descriptionEn, input.descriptionBn, true),
    category: input.category,
    eventTypeIds: input.eventTypeIds.map(oid),
    featured: input.featured,
    basePricePaise: input.basePrice,
    specialPerPlatePaise: input.specialPerPlate,
    ...offset,
    includedServiceValuePaise: input.includedServiceValue,
    discountIds: input.discountIds.map(oid),
    guestCapacity: { min: input.minGuests, max: input.maxGuests },
    baseSet,
    addOnIds: input.addOnIds.map(oid),
    inclusions: input.inclusions.map((i) => l10n(i.en, i.bn)),
    exclusions: input.exclusions.map((i) => l10n(i.en, i.bn)),
    terms: l10n(input.termsEn, input.termsBn, true),
    customisation: input.parts,
  } satisfies Partial<PackageDoc>;

  return withTransaction(async () => {
    await checkLinks(owner, after);
    await dishNames(owner, baseSet.menu.sections);
    if (!input.id) {
      const id = await add(owner, { ...after, slug: await freeSlug(Package, owner, input.nameEn) });
      await log(owner, "package.added", id, null, after);
      return id;
    }
    const old = await Package.findOne(own(owner, input.id)).lean<PackageDoc>();
    if (!old) throw notFound();
    if (old.status === "active") checkComplete(baseSet);
    // Customers with their own copy are told only when something in it would be different (PKG-06).
    const noticed = JSON.stringify(inCopy(old)) !== JSON.stringify(inCopy({ ...old, ...after }));
    // The address follows the name until the package is on the website (D-201). The seed finds its own package by its address.
    const renamed = old.status === "draft" && !old.isCateringBase && slugify(input.nameEn) !== slugify(old.name.en);
    const slug = renamed ? await freeSlug(Package, owner, input.nameEn) : old.slug;
    await updateVersioned(Package, owner, input.id, input.version, { $set: { ...after, slug, revision: old.revision + (noticed ? 1 : 0) } });
    await log(owner, "package.changed", input.id, pick(old, after), after);
    return input.id;
  });
}

const inCopy = (row: PackageDoc) => ({ ...pricedParts(row), baseSet: baseOf(row.baseSet) });

/**
 * The special rate as a difference to the normal one, so it follows menus and guests (D-033). While
 * the normal rate is missing there is nothing to compare with; the owner's page says so.
 */
async function offsetFor(owner: OwnerContext, set: BaseSet, special: number | null) {
  if (special === null) return { perPlateOffsetPaise: 0, offsetConfigVersion: "" };
  const config = await getPricingConfig(owner);
  const offset = packageOffset(config, draftCatering(baseOf(set)), special);
  return { perPlateOffsetPaise: offset ?? 0, offsetConfigVersion: offset === null ? "" : config.version };
}

/** Everything linked must be this business's own (SEC-02). */
async function checkLinks(owner: OwnerContext, p: Pick<PackageDoc, "eventTypeIds" | "discountIds" | "addOnIds" | "baseSet">): Promise<void> {
  const mine = (ids: Types.ObjectId[]) => ({ businessId: owner.businessId, _id: { $in: ids } });
  const all = (ids: Types.ObjectId[], found: number) => {
    if (new Set(ids.map(String)).size !== found) throw notFound();
  };
  const { services } = p.baseSet;
  const serviceIds = [...p.addOnIds, ...services.map((s) => s.serviceId)];
  // One after the other: a transaction cannot run two reads at the same time.
  all(p.eventTypeIds, await EventType.countDocuments(mine(p.eventTypeIds)));
  all(p.discountIds, await Discount.countDocuments(mine(p.discountIds)));
  all(serviceIds, await Service.countDocuments(mine(serviceIds)));
  const rules = await ServicePricingRule.find(mine(services.flatMap((s) => s.ruleId ?? [])), { serviceId: 1 }).lean();
  for (const s of services) {
    if (s.ruleId && !rules.some((r) => r._id.equals(s.ruleId!) && r.serviceId.equals(s.serviceId))) throw notFound();
  }
}

/** A package on the website has something to eat, unless it is only about serving. */
function checkComplete(set: BaseSet): void {
  if (set.cateringType === "SERVING_ONLY" || set.menu.sections.some((s) => s.slots.length > 0)) return;
  throw new AppError("VALIDATION", { messageKey: "packages.errors.emptyMenu" });
}

const LINKED = {
  eventTypeIds: { model: EventType, as: "eventTypes" },
  discountIds: { model: Discount, as: "offers" },
  addOnIds: { model: Service, as: "addOns" },
  serviceIds: { model: Service, as: "services" },
};

/** Written with names instead of ids, so the change log can be read. */
async function log(owner: OwnerContext, action: string, id: string, before: Record<string, unknown> | null, after: Record<string, unknown>) {
  const readable = async (side: Record<string, unknown>, old: boolean) => {
    const { baseSet, ...rest } = side as { baseSet: BaseSet };
    const { menu, services, ...set } = baseSet;
    return {
      ...rest,
      ...set,
      menu: asText(menu.sections, await dishNames(owner, menu.sections, old)),
      serviceIds: services.map((s) => s.serviceId),
      requiredServices: services.filter((s) => s.required).length,
    };
  };
  const change = { before: before && (await readable(before, true)), after: await readable(after, false) };
  await recordPricingChange(owner, { action, entity: "package", entityId: id, ...(await withNames(owner, change, LINKED)) });
}

async function add(owner: OwnerContext, values: Partial<PackageDoc>): Promise<string> {
  const [row] = await Package.create([{ ...values, status: "draft", businessId: owner.businessId, createdBy: owner.userId }]);
  return row!._id.toHexString();
}

/** A copy without pictures (each picture belongs to one package), as a draft. */
export async function duplicatePackage(owner: OwnerContext, id: string): Promise<string> {
  return withTransaction(async () => {
    const row = await Package.findOne({ _id: id, businessId: owner.businessId }).lean<PackageDoc>();
    if (!row) throw notFound();
    const name = { en: `${row.name.en} (copy)`, bn: row.name.bn ? `${row.name.bn} (কপি)` : "" };
    const copy = await add(owner, {
      ...pricedParts(row),
      name,
      slug: await freeSlug(Package, owner, name.en),
      description: row.description,
      category: row.category,
      eventTypeIds: row.eventTypeIds,
      specialPerPlatePaise: row.specialPerPlatePaise,
      offsetConfigVersion: row.offsetConfigVersion,
      includedServiceValuePaise: row.includedServiceValuePaise,
      addOnIds: row.addOnIds,
      inclusions: row.inclusions,
      exclusions: row.exclusions,
      terms: row.terms,
    });
    await recordPricingChange(owner, {
      action: "package.copied",
      entity: "package",
      entityId: copy,
      changes: [{ field: name.en, from: null, to: `copy of ${row.name.en}` }],
    });
    return copy;
  });
}

export async function setPackageStatus(owner: OwnerContext, id: string, status: PackageStatus): Promise<void> {
  await withTransaction(async () => {
    const row = await Package.findOneAndUpdate(
      { _id: id, businessId: owner.businessId },
      { $set: { status, archivedAt: status === "archived" ? new Date() : null }, $inc: { version: 1 } },
    ).lean<PackageDoc>();
    if (!row) throw notFound();
    if (status === "active") checkComplete(row.baseSet);
    const action = { active: "shown", inactive: "hidden", draft: "restored", archived: "archived" }[status];
    await recordPricingChange(owner, {
      action: `package.${action}`,
      entity: "package",
      entityId: id,
      changes: [{ field: row.name.en, from: row.status, to: status }],
    });
  });
}

const mediaOwner = (owner: OwnerContext): MediaOwner => ({
  businessId: owner.businessId,
  userId: owner.userId,
  ownerKind: "business",
  ownerId: owner.businessId,
});

export async function addPackageImage(owner: OwnerContext, packageId: string, assetId: Types.ObjectId): Promise<void> {
  if (!(await Package.exists(own(owner, packageId)))) throw notFound();
  const asset = await finishUpload(mediaOwner(owner), assetId, "package");
  const { matchedCount } = await Package.updateOne(
    { ...own(owner, packageId), [`imageAssetIds.${MAX_PACKAGE_IMAGES - 1}`]: { $exists: false } },
    { $push: { imageAssetIds: asset._id }, $inc: { version: 1 } },
  );
  if (matchedCount > 0) return;
  await removeAsset(mediaOwner(owner), asset._id);
  throw new AppError("VALIDATION", { messageKey: "validation.tooLarge" });
}

/** The first picture is the one in lists. */
export async function makeMainPackageImage(owner: OwnerContext, packageId: string, assetId: Types.ObjectId): Promise<void> {
  await withTransaction(async () => {
    const { matchedCount } = await Package.updateOne(
      { ...own(owner, packageId), imageAssetIds: assetId },
      { $pull: { imageAssetIds: assetId } },
    );
    if (matchedCount === 0) throw notFound();
    await Package.updateOne(own(owner, packageId), {
      $push: { imageAssetIds: { $each: [assetId], $position: 0 } },
      $inc: { version: 1 },
    });
  });
}

export async function removePackageImage(owner: OwnerContext, packageId: string, assetId: Types.ObjectId): Promise<void> {
  const { matchedCount } = await Package.updateOne(
    { ...own(owner, packageId), imageAssetIds: assetId },
    { $pull: { imageAssetIds: assetId }, $inc: { version: 1 } },
  );
  if (matchedCount === 0) throw notFound();
  await removeAsset(mediaOwner(owner), assetId);
}

/** Adds the Catering Base Package once (PKG-02): the sample menu, no price, not on the website. */
export async function seedPackages(ctx: BusinessContext): Promise<number> {
  await Package.init();
  const { businessId } = ctx;
  return withTransaction(async () => {
    if (await Package.exists({ businessId, slug: SEED_CATERING_BASE.slug })) return 0;
    const menu = await MenuTemplate.findOne({ businessId, slug: SEED_MENU.slug }).lean();
    if (!menu) throw new Error("The Catering Base Package needs the sample menu; run the menu step first.");
    await Package.create([
      {
        ...SEED_CATERING_BASE,
        businessId,
        category: "basic",
        isCateringBase: true,
        baseSet: { cateringType: "COMPLETE", guestCount: SEED_MENU.guests, menu: { sections: menu.sections } },
      },
    ]);
    return 1;
  });
}
