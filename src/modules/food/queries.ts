import { Types } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { text2 } from "@/modules/catalog/dto";
import { publicMediaUrls } from "@/modules/media/queries";
import { DISH_CATEGORY_KEYS } from "./constants";
import type { DraftSection } from "@/modules/menus/draft";
import { menuDishIds } from "@/modules/menus/edit";
import type { GoneDish, PublicDishes } from "./dto";
import { MenuCategory, MenuItem, type MenuItemDoc } from "./model";

/** Every dish that can be ordered now, with the categories in the owner's order (FOOD-01, MB-01). */
export async function listPublicDishes(ctx: BusinessContext): Promise<PublicDishes> {
  return cachedDishes(ctx.businessId.toHexString());
}

async function cachedDishes(businessId: string): Promise<PublicDishes> {
  "use cache";
  publicCache("menus");
  await connectDb();
  const ctx: BusinessContext = { businessId: new Types.ObjectId(businessId) };
  const [categories, rows] = await Promise.all([
    scoped(MenuCategory, ctx).find({ active: true }).sort({ order: 1, _id: 1 }),
    scoped(MenuItem, ctx).find({ active: true, available: true }).sort({ nameEn: 1, _id: 1 }),
  ]);
  const urls = await publicMediaUrls(ctx, rows.flatMap((d) => d.imageAssetId ?? []));
  const here = new Set(rows.map((d) => d._id.toHexString()));
  const place = new Map(categories.map((c, i) => [c._id.toHexString(), i]));
  const position = (d: MenuItemDoc) => place.get(d.categoryId.toHexString()) ?? categories.length;
  return {
    categories: categories.map((c) => ({
      id: c._id.toHexString(),
      slug: c.slug,
      name: text2(c.name),
      illustrationKey: DISH_CATEGORY_KEYS.find((key) => key === c.illustrationKey) ?? null,
    })),
    dishes: rows
      .sort((a, b) => position(a) - position(b))
      .map((d) => ({
        id: d._id.toHexString(),
        slug: d.slug,
        name: text2({ en: d.nameEn, bn: d.nameBn }),
        description: text2(d.description),
        categoryId: d.categoryId.toHexString(),
        diet: d.diet,
        premium: d.tier === "premium" && !d.isLiveCounter,
        liveCounter: d.isLiveCounter,
        imageUrl: (d.imageAssetId && urls.get(d.imageAssetId.toHexString())) || null,
        alternativeIds: d.alternativeIds.map((id) => id.toHexString()).filter((id) => here.has(id)),
        keywords: [...d.searchKeywords],
      })),
  };
}

/** Names for dishes in a draft that can no longer be ordered, so the notice can say which (SRV-07). */
export async function listGoneDishes(ctx: BusinessContext, dishIds: string[]): Promise<GoneDish[]> {
  const { dishes } = await listPublicDishes(ctx);
  const here = new Set(dishes.map((d) => d.id));
  const gone = [...new Set(dishIds)].filter((id) => Types.ObjectId.isValid(id) && !here.has(id));
  if (gone.length === 0) return [];
  await connectDb();
  const rows = await scoped(MenuItem, ctx, { includeArchived: true }).find({ _id: { $in: gone } });
  return rows.map((d) => ({
    id: d._id.toHexString(),
    name: text2({ en: d.nameEn, bn: d.nameBn }),
    categoryId: d.categoryId.toHexString(),
    alternativeIds: d.alternativeIds.map((id) => id.toHexString()).filter((id) => here.has(id)),
  }));
}

/** The premium dishes of a menu, also ones that can no longer be ordered: a package may not allow adding them. */
export async function findPremium(ctx: BusinessContext, sections: readonly DraftSection[]): Promise<Set<string>> {
  const rows = await scoped(MenuItem, ctx, { includeArchived: true }).find({
    _id: { $in: menuDishIds(sections) },
    tier: "premium",
    isLiveCounter: false,
  });
  return new Set(rows.map((r) => r._id.toHexString()));
}
