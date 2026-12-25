import { Types } from "mongoose";
import { diffChanges, type FieldChange } from "@/core/audit";
import { AppError, notFound } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { updateVersioned } from "@/lib/db/versioned";
import { cleanText, searchKey } from "@/lib/sanitize";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { withNames } from "@/modules/pricing/log-names";
import { type MoveInput, orderWrites } from "@/modules/pricing/order";
import { archived, l10n, type OwnerContext, pick, recordPricingChange } from "@/modules/pricing/service";
import { freeSlug, slugify } from "@/modules/pricing/slug";
import { recordAudit } from "@/modules/system/service";
import { type CsvDish, dishCsv, type ImportProblem, readDishCsv } from "./csv";
import { MenuCategory, MenuItem, type MenuItemDoc } from "./model";
import type { BulkDishInput, DishCategoryInput, DishInput, QuickDishInput } from "./schema";
import { SEED_DISH_CATEGORIES, SEED_DISHES } from "./seed-data";

const own = (owner: BusinessContext, id: string | Types.ObjectId) => ({ _id: id, businessId: owner.businessId, archivedAt: null });

/** What a customer pays depends on these; changing one raises the pricing revision (D-017). */
const PRICE_FIELDS = new Set([
  "tier",
  "isLiveCounter",
  "counterRule",
  "sellingPaise",
  "internalCostPaise",
  "premiumSurchargePaise",
  "countsTowardSlab",
]);

const LINKED = { categoryId: { model: MenuCategory, as: "category" }, alternativeIds: { model: MenuItem, as: "alternatives" } };

async function logDish(
  owner: OwnerContext,
  entityId: string,
  action: string,
  change: { before?: Record<string, unknown> | null; after?: Record<string, unknown>; changes?: FieldChange[] },
  pricing: boolean,
): Promise<void> {
  const entry = { action, entity: "menuItem", entityId, ...change };
  if (pricing) return recordPricingChange(owner, entry);
  await recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "content", ...entry });
}

/** "Kosha Mangsho, কষা মাংস" → what the dish search compares with. */
export const keywordList = (text: string): string[] =>
  [...new Set(text.split(/[,;\n]/).map((k) => searchKey(cleanText(k, { maxLength: 60 }))).filter(Boolean))].slice(0, 20);

export async function saveDish(owner: OwnerContext, input: DishInput): Promise<string> {
  const after = {
    nameEn: cleanText(input.nameEn),
    nameBn: cleanText(input.nameBn),
    categoryId: new Types.ObjectId(input.categoryId),
    diet: input.diet,
    tier: input.tier,
    isLiveCounter: input.isLiveCounter,
    counterRule: input.isLiveCounter ? input.counterRule : null,
    sellingPaise: input.selling,
    internalCostPaise: input.cost,
    // Kept only while the dish is premium, so an old surcharge cannot come back unnoticed.
    premiumSurchargePaise: input.tier === "premium" ? input.surcharge : null,
    description: l10n(input.descriptionEn, input.descriptionBn, true),
    searchKeywords: keywordList(input.keywords),
    alternativeIds: input.alternativeIds.filter((id) => id !== input.id).map((id) => new Types.ObjectId(id)),
    countsTowardSlab: input.countsTowardSlab,
    available: input.available,
    active: input.active,
  };
  return withTransaction(async () => {
    await checkCategory(owner, after.categoryId);
    const known = await MenuItem.countDocuments({ businessId: owner.businessId, _id: { $in: after.alternativeIds } });
    if (known !== new Set(input.alternativeIds.filter((id) => id !== input.id)).size) throw notFound();
    if (!input.id) return createDish(owner, after);
    const old = await MenuItem.findOne(own(owner, input.id)).lean();
    if (!old) throw notFound();
    await updateVersioned(MenuItem, owner, input.id, input.version, { $set: after });
    const before = pick(old, after);
    const pricing = diffChanges(before, after).some((c) => PRICE_FIELDS.has(c.field.split(".")[0]!));
    await logDish(owner, input.id, "dish.changed", await withNames(owner, { before, after }, LINKED), pricing);
    return input.id;
  });
}

async function checkCategory(owner: OwnerContext, id: Types.ObjectId): Promise<{ slug: string }> {
  const row = await MenuCategory.findOne(own(owner, id)).lean();
  if (!row) throw new AppError("VALIDATION", { fieldErrors: { categoryId: "validation.chooseOne" } });
  return row;
}

async function createDish(owner: OwnerContext, after: Partial<MenuItemDoc> & { nameEn: string }): Promise<string> {
  const [row] = await MenuItem.create([
    { ...after, slug: await freeSlug(MenuItem, owner, after.nameEn), businessId: owner.businessId, createdBy: owner.userId },
  ]);
  const id = row!._id.toHexString();
  await logDish(owner, id, "dish.added", await withNames(owner, { after }, LINKED), true);
  return id;
}

/** Name, category and veg or non-veg; the rest can follow later (FOOD-03). */
export async function quickAddDish(owner: OwnerContext, input: QuickDishInput): Promise<string> {
  const categoryId = new Types.ObjectId(input.categoryId);
  return withTransaction(async () => {
    const isLiveCounter = (await checkCategory(owner, categoryId)).slug === "live-counter";
    return createDish(owner, {
      nameEn: cleanText(input.nameEn),
      nameBn: cleanText(input.nameBn),
      categoryId,
      diet: input.diet,
      isLiveCounter,
      countsTowardSlab: !isLiveCounter, // a counter is charged by its own rule (FOOD-04)
    });
  });
}

const BULK_FIELD = { surcharge: "premiumSurchargePaise" } as const;

/** Returns how many dishes really changed. A surcharge is only given to premium dishes. */
export async function bulkEditDishes(owner: OwnerContext, input: BulkDishInput): Promise<number> {
  const field = input.field === "surcharge" ? BULK_FIELD.surcharge : input.field;
  const value = input.field === "categoryId" ? new Types.ObjectId(input.value) : input.value;
  const set = { [field]: value, ...(input.field === "tier" && input.value === "normal" ? { premiumSurchargePaise: null } : {}) };
  return withTransaction(async () => {
    if (input.field === "categoryId") await checkCategory(owner, value as Types.ObjectId);
    const rows = await MenuItem.find({
      businessId: owner.businessId,
      archivedAt: null,
      _id: { $in: input.ids },
      ...(input.field === "surcharge" ? { tier: "premium" } : {}),
    }).lean();
    const changing = rows.filter((r) => String(r[field as keyof MenuItemDoc]) !== String(value));
    if (changing.length === 0) return 0;
    await MenuItem.updateMany({ _id: { $in: changing.map((r) => r._id) } }, { $set: set, $inc: { version: 1 } });
    const name = (id: unknown) => names.get(String(id)) ?? id;
    const names = new Map((await MenuCategory.find({ businessId: owner.businessId }).lean()).map((c) => [String(c._id), c.name.en]));
    const shown = (v: unknown) => (input.field === "categoryId" ? name(v) : v);
    const label = input.field === "categoryId" ? LINKED.categoryId.as : field;
    await logDish(
      owner,
      "many",
      "dishes.changed_together",
      { changes: changing.map((r) => ({ field: `${r.nameEn}: ${label}`, from: shown(r[field as keyof MenuItemDoc]), to: shown(value) })) },
      PRICE_FIELDS.has(field),
    );
    return changing.length;
  });
}

/** Old menus and bookings keep their own copy of the dish. */
export async function setDishArchived(owner: OwnerContext, id: string, archive: boolean): Promise<void> {
  await withTransaction(async () => {
    const row = await MenuItem.findOneAndUpdate(
      { _id: id, businessId: owner.businessId },
      { $set: { archivedAt: archive ? new Date() : null, active: !archive }, $inc: { version: 1 } },
    ).lean();
    if (!row) throw notFound();
    const changes = archive ? archived(row.nameEn) : [{ field: row.nameEn, from: "archived", to: "in use" }];
    await logDish(owner, id, archive ? "dish.archived" : "dish.restored", { changes }, false);
  });
}

const mediaOwner = (owner: OwnerContext): MediaOwner => ({
  businessId: owner.businessId,
  userId: owner.userId,
  ownerKind: "business",
  ownerId: owner.businessId,
});

/** Sets the dish's picture, or takes it away; the picture it replaces is deleted. */
export async function setDishImage(owner: OwnerContext, dishId: string, assetId: Types.ObjectId | null): Promise<void> {
  if (!(await MenuItem.exists(own(owner, dishId)))) throw notFound();
  if (assetId) await finishUpload(mediaOwner(owner), assetId, "dish");
  // The form does not hold the picture, so its version stays: changing one never blocks the other.
  const old = await MenuItem.findOneAndUpdate(own(owner, dishId), { $set: { imageAssetId: assetId } }).lean();
  if (old?.imageAssetId && !old.imageAssetId.equals(assetId ?? undefined)) await removeAsset(mediaOwner(owner), old.imageAssetId);
}

// --- CSV (FOOD-03) ---

export async function exportDishes(owner: OwnerContext): Promise<string> {
  const [categories, dishes] = await withTransaction(async () => {
    const c = await MenuCategory.find({ businessId: owner.businessId }).lean();
    const d = await MenuItem.find({ businessId: owner.businessId, archivedAt: null }).sort({ nameEn: 1 }).lean();
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "export",
      action: "dishes.exported",
      entity: "menuItem",
      changes: [{ field: "Dishes in the file", from: null, to: d.length }],
    });
    return [c, d] as const;
  });
  const slugs = new Map(categories.map((c) => [c._id.toHexString(), c.slug]));
  return dishCsv(dishes.map((d) => ({ ...d, categorySlug: slugs.get(d.categoryId.toHexString()) ?? "" })));
}

export interface DishImportResult {
  added: number;
  changed: number;
  unchanged: number;
  problems: ImportProblem[];
  /** true only when the dishes are really in the database */
  saved: boolean;
}

/** All or nothing: with one problem in the file no dish is touched. */
export async function importDishes(owner: OwnerContext, text: string, save: boolean): Promise<DishImportResult> {
  return withTransaction(async () => {
    const everyCategory = await MenuCategory.find({ businessId: owner.businessId }).lean();
    const categoryNames = new Map(everyCategory.map((c) => [String(c._id), c.name.en]));
    const categories = everyCategory.filter((c) => !c.archivedAt);
    const { dishes, problems } = readDishCsv(text, new Map(categories.map((c) => [c.slug, c._id])), keywordList);
    const rows = await MenuItem.find({ businessId: owner.businessId }).lean();
    const bySlug = new Map(rows.map((r) => [r.slug, r]));
    const cleaned = dishes.map((d) => ({ ...d, set: cleanDish(d.set) }));

    const changes: FieldChange[] = [];
    const writes: Parameters<typeof MenuItem.bulkWrite>[0] = [];
    const taken = new Set(bySlug.keys());
    let [added, changed] = [0, 0];
    for (const { line, slug, set } of cleaned) {
      const old = slug ? bySlug.get(slug) : undefined;
      if (slug && (!old || old.archivedAt)) {
        problems.push({ line, text: `code: there is no dish “${slug}”. Leave the code empty to add a new dish.` });
        continue;
      }
      if (!old) {
        const twin = rows.find((r) => !r.archivedAt && searchKey(r.nameEn) === searchKey(set.nameEn));
        if (twin) problems.push({ line, text: `name_en: “${twin.nameEn}” is already in the list. Use its code “${twin.slug}” to change it.` });
        const free = nextFree(slugify(set.nameEn), taken);
        taken.add(free);
        added += 1;
        changes.push({ field: set.nameEn, from: null, to: "added" });
        writes.push({ insertOne: { document: { ...set, slug: free, businessId: owner.businessId, createdBy: owner.userId } as never } });
        continue;
      }
      const differences = diffChanges(pick(old, set), set);
      if (differences.length === 0) continue;
      changed += 1;
      changes.push(
        ...differences.map((d) =>
          d.field === "categoryId"
            ? { field: `${old.nameEn}: category`, from: categoryNames.get(String(d.from)), to: categoryNames.get(String(d.to)) }
            : { ...d, field: `${old.nameEn}: ${d.field}` },
        ),
      );
      writes.push({
        updateOne: {
          filter: { _id: old._id },
          update: { $set: { ...set, ...(set.isLiveCounter ? {} : { counterRule: null }) }, $inc: { version: 1 } },
        },
      });
    }
    problems.sort((a, b) => a.line - b.line);
    const saved = save && problems.length === 0 && writes.length > 0;
    if (saved) {
      await MenuItem.bulkWrite(writes);
      const shown = changes.slice(0, 100);
      if (changes.length > shown.length) shown.push({ field: "More changes", from: null, to: changes.length - shown.length });
      await logDish(owner, "many", "dishes.imported", { changes: shown }, true);
    }
    return { added, changed, unchanged: dishes.length - added - changed, problems: problems.slice(0, 100), saved };
  });
}

const cleanDish = (set: CsvDish["set"]): CsvDish["set"] => ({
  ...set,
  nameEn: cleanText(set.nameEn),
  nameBn: cleanText(set.nameBn),
  description: l10n(set.description.en, set.description.bn ?? "", true),
});

function nextFree(base: string, taken: Set<string>): string {
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
  return slug;
}

// --- Dish categories (FOOD-02) ---

const logCategory = (owner: OwnerContext, action: string, id: string, change: { before?: Record<string, unknown> | null; after?: Record<string, unknown>; changes?: FieldChange[] }) =>
  recordAudit(owner, { actorUserId: owner.userId, actorRole: "owner", category: "content", action, entity: "menuCategory", entityId: id, ...change });

export async function saveDishCategory(owner: OwnerContext, input: DishCategoryInput): Promise<string> {
  const after = { name: l10n(input.nameEn, input.nameBn), active: input.active };
  return withTransaction(async () => {
    if (input.id) {
      const old = await MenuCategory.findOne(own(owner, input.id)).lean();
      if (!old) throw notFound();
      await updateVersioned(MenuCategory, owner, input.id, input.version, { $set: after });
      await logCategory(owner, "dish_category.changed", input.id, { before: pick(old, after), after });
      return input.id;
    }
    const last = await MenuCategory.findOne({ businessId: owner.businessId }).sort({ order: -1 }).lean();
    const [row] = await MenuCategory.create([
      {
        ...after,
        slug: await freeSlug(MenuCategory, owner, input.nameEn),
        order: (last?.order ?? -1) + 1,
        businessId: owner.businessId,
        createdBy: owner.userId,
      },
    ]);
    const id = row!._id.toHexString();
    await logCategory(owner, "dish_category.added", id, { after });
    return id;
  });
}

export async function moveDishCategory(owner: OwnerContext, input: MoveInput): Promise<void> {
  await withTransaction(async () => {
    const rows = await MenuCategory.find({ businessId: owner.businessId, archivedAt: null }).sort({ order: 1, _id: 1 }).lean();
    if (!rows.some((r) => r._id.toHexString() === input.id)) throw notFound();
    await MenuCategory.bulkWrite(orderWrites(rows, input));
  });
}

export async function archiveDishCategory(owner: OwnerContext, id: string): Promise<void> {
  await withTransaction(async () => {
    if (await MenuItem.exists({ businessId: owner.businessId, categoryId: id, archivedAt: null })) {
      throw new AppError("VALIDATION", { messageKey: "pricing.errors.categoryInUse" });
    }
    const row = await MenuCategory.findOneAndUpdate(own(owner, id), {
      $set: { archivedAt: new Date(), active: false },
      $inc: { version: 1 },
    }).lean();
    if (!row) throw notFound();
    await logCategory(owner, "dish_category.archived", id, { changes: archived(row.name.en) });
  });
}

// --- Starting data ---

/** Adds the 17 categories and the sample menu's dishes that are not there yet; never changes a row. */
export async function seedFood(ctx: BusinessContext): Promise<number> {
  const { businessId } = ctx;
  await Promise.all([MenuCategory.init(), MenuItem.init()]);
  return withTransaction(async () => {
    const categories = await MenuCategory.bulkWrite(
      SEED_DISH_CATEGORIES.map((c, order) => ({
        updateOne: {
          filter: { businessId, slug: c.slug },
          update: { $setOnInsert: { name: { en: c.en, bn: c.bn }, illustrationKey: c.slug, order, active: true } },
          upsert: true,
        },
      })),
    );
    const ids = new Map((await MenuCategory.find({ businessId }).lean()).map((c) => [c.slug, c._id]));
    const dishes = await MenuItem.bulkWrite(
      SEED_DISHES.map((d) => ({
        updateOne: {
          filter: { businessId, slug: d.slug },
          update: {
            $setOnInsert: {
              nameEn: d.en,
              nameBn: cleanText(d.bn), // the same form of Bengali letters as in typed names
              categoryId: ids.get(d.category)!,
              diet: d.diet ?? ("veg" as const),
              isLiveCounter: d.liveCounter ?? false,
              countsTowardSlab: !d.liveCounter,
              searchKeywords: (d.keywords ?? []).map(searchKey),
            },
          },
          upsert: true,
        },
      })),
    );
    return categories.upsertedCount + dishes.upsertedCount;
  });
}
