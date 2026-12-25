import { Types } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { escapeRegExp, searchKey } from "@/lib/sanitize";
import { publicMediaUrls } from "@/modules/media/queries";
import { EMPTY_RULE } from "@/modules/pricing/rule-fields";
import { ruleForm, rupeesText } from "@/modules/pricing/rule-input";
import { DISH_CATEGORY_KEYS, type Diet, type DishCategoryKey, type Tier } from "./constants";
import { MenuCategory, MenuItem } from "./model";
import type { DishForm } from "./schema";

/* For the owner's screens only: these results may hold costs. Never return them to anyone else. */

export interface DishCategoryRow {
  id: string;
  nameEn: string;
  nameBn: string;
  slug: string;
  active: boolean;
  version: number;
  dishes: number;
  illustrationKey: DishCategoryKey | null;
}

export async function listDishCategories(owner: BusinessContext): Promise<DishCategoryRow[]> {
  await connectDb();
  const [rows, dishes] = await Promise.all([
    scoped(MenuCategory, owner).find().sort({ order: 1, _id: 1 }),
    MenuItem.find(scoped(MenuItem, owner).filter(), { categoryId: 1 }).lean(),
  ]);
  return rows.map((c) => ({
    id: c._id.toHexString(),
    nameEn: c.name.en,
    nameBn: c.name.bn ?? "",
    slug: c.slug,
    active: c.active,
    version: c.version,
    dishes: dishes.filter((d) => d.categoryId.equals(c._id)).length,
    illustrationKey: DISH_CATEGORY_KEYS.find((k) => k === c.illustrationKey) ?? null,
  }));
}

export const DISH_VIEWS = ["all", "premium", "counter", "noprice", "hidden", "archived"] as const;
export type DishView = (typeof DISH_VIEWS)[number];

export interface DishRow {
  id: string;
  nameEn: string;
  nameBn: string;
  category: string;
  illustrationKey: DishCategoryKey | null;
  imageUrl: string | null;
  diet: Diet;
  tier: Tier;
  isLiveCounter: boolean;
  surchargePaise: number | null;
  /** the live counter's own price; false means Price on Request */
  counterPriced: boolean;
  countsTowardSlab: boolean;
  available: boolean;
  active: boolean;
}

export const DISH_PAGE_SIZE = 50;

const VIEW_FILTERS: Record<DishView, object> = {
  all: {},
  premium: { tier: "premium" },
  counter: { isLiveCounter: true },
  noprice: {
    $or: [
      { tier: "premium", isLiveCounter: false, premiumSurchargePaise: null },
      { isLiveCounter: true, "counterRule.type": { $in: [null, "ON_REQUEST"] } },
      { isLiveCounter: true, "counterRule.sellingPaise": null, "counterRule.tiers": { $size: 0 } },
    ],
  },
  hidden: { $or: [{ active: false }, { available: false }] },
  archived: { archivedAt: { $ne: null } },
};

export async function listDishes(
  owner: BusinessContext,
  { q, view, categoryId, page }: { q: string; view: DishView; categoryId: string; page: number },
): Promise<{ items: DishRow[]; total: number; totalPages: number }> {
  await connectDb();
  const words = { $regex: escapeRegExp(q), $options: "i" };
  const and = [
    VIEW_FILTERS[view],
    ...(categoryId && Types.ObjectId.isValid(categoryId) ? [{ categoryId: new Types.ObjectId(categoryId) }] : []),
    ...(q ? [{ $or: [{ nameEn: words }, { nameBn: words }, { searchKeywords: { $regex: escapeRegExp(searchKey(q)) } }] }] : []),
  ];
  const archived = view === "archived" ? { archivedAt: { $ne: null } } : {};
  const dishes = scoped(MenuItem, owner);
  const filter = { $and: and, ...archived };
  const [rows, total, categories] = await Promise.all([
    dishes.find(filter).sort({ nameEn: 1, _id: 1 }).skip((page - 1) * DISH_PAGE_SIZE).limit(DISH_PAGE_SIZE),
    dishes.countDocuments(filter),
    scoped(MenuCategory, owner, { includeArchived: true }).find(),
  ]);
  const urls = await publicMediaUrls(owner, rows.flatMap((r) => r.imageAssetId ?? []));
  const items = rows.map((r) => {
    const category = categories.find((c) => c._id.equals(r.categoryId));
    return {
      id: r._id.toHexString(),
      nameEn: r.nameEn,
      nameBn: r.nameBn,
      category: category?.name.en ?? "",
      illustrationKey: DISH_CATEGORY_KEYS.find((k) => k === category?.illustrationKey) ?? null,
      imageUrl: (r.imageAssetId && urls.get(r.imageAssetId.toHexString())) || null,
      diet: r.diet,
      tier: r.tier,
      isLiveCounter: r.isLiveCounter,
      surchargePaise: r.premiumSurchargePaise,
      counterPriced: Boolean(r.counterRule && (r.counterRule.sellingPaise !== null || r.counterRule.tiers.length > 0)),
      countsTowardSlab: r.countsTowardSlab,
      available: r.available,
      active: r.active,
    };
  });
  return { items, total, totalPages: Math.max(1, Math.ceil(total / DISH_PAGE_SIZE)) };
}

export interface DishRecord {
  form: DishForm;
  imageUrl: string | null;
  illustrationKey: DishCategoryKey | null;
  archived: boolean;
}

export async function getDishRecord(owner: BusinessContext, id: string): Promise<DishRecord | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDb();
  const row = await scoped(MenuItem, owner, { includeArchived: true }).findById(id);
  if (!row) return null;
  const [category, urls] = await Promise.all([
    scoped(MenuCategory, owner, { includeArchived: true }).findById(row.categoryId),
    publicMediaUrls(owner, row.imageAssetId ? [row.imageAssetId] : []),
  ]);
  return {
    archived: row.archivedAt !== null,
    imageUrl: [...urls.values()][0] ?? null,
    illustrationKey: DISH_CATEGORY_KEYS.find((k) => k === category?.illustrationKey) ?? null,
    form: {
      id,
      version: row.version,
      nameEn: row.nameEn,
      nameBn: row.nameBn,
      categoryId: row.categoryId.toHexString(),
      diet: row.diet,
      tier: row.tier,
      isLiveCounter: row.isLiveCounter,
      counterRule: ruleForm(row.counterRule ?? EMPTY_RULE),
      selling: rupeesText(row.sellingPaise),
      cost: rupeesText(row.internalCostPaise),
      surcharge: rupeesText(row.premiumSurchargePaise),
      descriptionEn: row.description.en ?? "",
      descriptionBn: row.description.bn ?? "",
      keywords: row.searchKeywords.join(", "),
      alternativeIds: row.alternativeIds.map((a) => a.toHexString()),
      countsTowardSlab: row.countsTowardSlab,
      available: row.available,
      active: row.active,
    },
  };
}

export interface DishOption {
  id: string;
  nameEn: string;
  nameBn: string;
  category: string;
  keywords: string[];
  countsTowardSlab: boolean;
  premium: boolean;
  /** can be put on a menu now */
  usable: boolean;
}

/** For choosing dishes in the menu editor and as alternatives. */
export async function listDishOptions(owner: BusinessContext): Promise<DishOption[]> {
  await connectDb();
  const [rows, categories] = await Promise.all([
    scoped(MenuItem, owner).find().sort({ nameEn: 1 }),
    scoped(MenuCategory, owner).find(),
  ]);
  const names = new Map(categories.map((c) => [c._id.toHexString(), c.name.en]));
  return rows.map((r) => ({
    id: r._id.toHexString(),
    nameEn: r.nameEn,
    nameBn: r.nameBn,
    category: names.get(r.categoryId.toHexString()) ?? "",
    keywords: r.searchKeywords,
    countsTowardSlab: r.countsTowardSlab,
    premium: r.tier === "premium",
    usable: r.active && r.available,
  }));
}
