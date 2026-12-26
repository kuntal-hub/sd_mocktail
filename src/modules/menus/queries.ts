import { Types } from "mongoose";
import type { MenuForCard } from "@/core/designs";
import { typedNumber } from "@/core/digits";
import { type CateringType, MAX_COUNT } from "@/core/pricing";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { type Text2, text2 } from "@/modules/catalog/dto";
import type { PricingConfig } from "@/core/pricing";
import type { PublicDishes } from "@/modules/food/dto";
import { listGoneDishes, listPublicDishes } from "@/modules/food/queries";
import { type DraftRecord, type DraftSection, emptyDraft, type PlanDraft, type SavedPrice } from "./draft";
import { draftSections, priceOut } from "./draft-server";
import { addDish, countPlaces, menuDishIds, withoutDishes } from "./edit";
import { MenuTemplate, SavedMenu, type SavedMenuDoc } from "./model";

// --- Templates for visitors (MENU-01, MB-04) ---

/** A menu of the owner to start from. The dishes come with it; prices never do. */
export interface PublicMenuTemplate {
  id: string;
  slug: string;
  name: Text2;
  description: Text2;
  featured: boolean;
  isSample: boolean;
  suggestedCateringType: CateringType | null;
  suggestedGuests: number | null;
  sections: DraftSection[];
}

export async function listPublicMenus(ctx: BusinessContext): Promise<PublicMenuTemplate[]> {
  return cachedMenus(ctx.businessId.toHexString());
}

async function cachedMenus(businessId: string): Promise<PublicMenuTemplate[]> {
  "use cache";
  publicCache("menus");
  await connectDb();
  const rows = await scoped(MenuTemplate, { businessId: new Types.ObjectId(businessId) })
    .find({ status: "active" })
    .sort({ featured: -1, _id: 1 });
  return rows.map((m) => ({
    id: m._id.toHexString(),
    slug: m.slug,
    name: text2(m.name),
    description: text2(m.description),
    featured: m.featured,
    isSample: m.isSample,
    suggestedCateringType: m.suggestedCateringType,
    suggestedGuests: m.suggestedGuests,
    sections: draftSections(m.sections),
  }));
}

/** What the address of the builder asks for: one of the owner's menus, or dishes picked on the website. */
export function startingDraft(
  { fallback, dishes, config }: { fallback: PlanDraft; dishes: PublicDishes; config: PricingConfig },
  templates: PublicMenuTemplate[],
  query: Record<string, string | string[] | undefined>,
  locale: "en" | "bn",
): PlanDraft | null {
  const template = templates.find((m) => m.slug === query.template);
  if (template) {
    const here = new Set(dishes.dishes.map((d) => d.id));
    const gone = menuDishIds(template.sections).filter((id) => !here.has(id));
    const type = template.suggestedCateringType;
    return {
      ...fallback,
      name: template.name[locale],
      sections: withoutDishes(template.sections, new Set(gone)),
      guests: template.suggestedGuests ?? 0,
      cateringType: type && config.catering.types[type].enabled ? type : fallback.cateringType,
      templateId: template.id,
    };
  }
  if (typeof query.dishes !== "string") return null;
  const places = { categories: dishes.categories, categoryOf: (id: string) => dishes.dishes.find((d) => d.id === id)?.categoryId };
  const picked = query.dishes
    .split(",")
    .slice(0, 60)
    .flatMap((slug) => dishes.dishes.find((d) => d.slug === slug)?.id ?? []);
  if (picked.length === 0) return null;
  const guests = typeof query.guests === "string" ? Math.min(Number(typedNumber(query.guests)), MAX_COUNT) : 0;
  return { ...fallback, guests, sections: picked.reduce<DraftSection[]>((menu, id) => addDish(menu, id, places), []) };
}

// --- A customer's own menus (MB-06). Every read names the customer (SEC-02). ---

export type CustomerContext = BusinessContext & { customerId: Types.ObjectId };

export interface SavedMenuRow {
  id: string;
  name: string;
  cateringType: CateringType;
  guests: number;
  dishes: number;
  price: SavedPrice | null;
  /** ISO time of the last change */
  changedAt: string;
}

export async function listSavedMenus(customer: CustomerContext): Promise<SavedMenuRow[]> {
  await connectDb();
  const rows = await scoped(SavedMenu, customer).find({ customerId: customer.customerId }).sort({ updatedAt: -1 });
  return rows.map((m) => ({
    id: m._id.toHexString(),
    name: m.name,
    cateringType: m.cateringType,
    guests: m.guestCount,
    dishes: countPlaces(draftSections(m.sections)),
    price: priceOut(m.lastPrice),
    changedAt: m.updatedAt.toISOString(),
  }));
}

/** The same menus with their dishes, for "Start from a ready menu". */
export async function listMenusToStartFrom(customer: CustomerContext) {
  await connectDb();
  const rows = await scoped(SavedMenu, customer).find({ customerId: customer.customerId }).sort({ updatedAt: -1 });
  return rows
    .map((m) => ({ id: m._id.toHexString(), name: m.name, sections: draftSections(m.sections) }))
    .filter((m) => m.sections.length > 0)
    .map((m) => ({ ...m, dishes: countPlaces(m.sections) }));
}

const menuDraft = (m: SavedMenuDoc) =>
  emptyDraft({
    name: m.name,
    cateringType: m.cateringType,
    guests: m.guestCount,
    sections: draftSections(m.sections),
    templateId: m.sourceTemplateId?.toHexString() ?? "",
  });

/** One menu of this customer, or null: not there, deleted and someone else's all look the same. */
export async function getSavedMenu(customer: CustomerContext, id: string): Promise<DraftRecord | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  await connectDb();
  const row = await scoped(SavedMenu, customer).findOne({ _id: id, customerId: customer.customerId });
  if (!row) return null;
  return { id, version: row.version, clientRev: row.clientRev, draft: menuDraft(row), price: priceOut(row.lastPrice) };
}

/** A menu to read: sections with the dishes of each place. */
export interface MenuWords {
  title: Text2;
  places: Text2[][];
}

/** `served`: the dishes that will be served. `offered`: every dish a place lets people choose from. */
export async function menuWords(ctx: BusinessContext, sections: readonly DraftSection[], show: "served" | "offered"): Promise<MenuWords[]> {
  const { dishes } = await listPublicDishes(ctx);
  const here = new Set(dishes.map((d) => d.id));
  const gone = await listGoneDishes(ctx, menuDishIds(sections).filter((dish) => !here.has(dish)));
  const names = new Map([...dishes, ...gone].map((d) => [d.id, d.name]));
  return sections.map((s) => ({
    title: s.title,
    places: s.slots
      .map((slot) => slot.options.filter((o) => o.isDefault || show === "offered").flatMap((o) => names.get(o.menuItemId) ?? []))
      .filter((place) => place.length > 0),
  }));
}

/** What someone with a private link reads: the dishes that will be served, and nothing about price or person. */
export interface SharedMenuView {
  name: string;
  guests: number;
  sections: MenuWords[];
}

/** The caller has found the id behind a working link (modules/shares). Null when the menu was deleted. */
export async function getSharedMenu(ctx: BusinessContext, id: Types.ObjectId): Promise<SharedMenuView | null> {
  await connectDb();
  const row = await scoped(SavedMenu, ctx).findOne({ _id: id });
  if (!row) return null;
  return { name: row.name, guests: row.guestCount, sections: await menuWords(ctx, draftSections(row.sections), "served") };
}

/** One of the customer's own menus, for the words of a printed menu card (MENU-07). */
export async function getMenuForCard(customer: CustomerContext, id: string): Promise<MenuForCard | null> {
  if (!(await getSavedMenu(customer, id))) return null;
  const menu = await getSharedMenu(customer, new Types.ObjectId(id));
  return menu && { courses: menu.sections.map((s) => ({ name: s.title, dishes: s.places.flat().map((name) => ({ name })) })) };
}
