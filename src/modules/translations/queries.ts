import type { Types } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Business, Settings } from "@/modules/business/model";
import { EventType, Service, ServiceCategory, ServicePricingRule } from "@/modules/catalog/model";
import { MenuCategory, MenuItem } from "@/modules/food/model";
import { MenuTemplate } from "@/modules/menus/model";
import { Discount, ServiceZone } from "@/modules/pricing/model";

/** One record whose Bengali text is not complete. Until it is, visitors see the English text there. */
export interface TranslationGap {
  id: string;
  name: string;
  /** "Name", "Description": the texts to add */
  missing: string[];
  /** where the owner can add them; null when no screen changes this record yet */
  href: string | null;
}
export interface TranslationGroup {
  title: string;
  /** how many records were looked at */
  total: number;
  gaps: TranslationGap[];
}

type Text = { en?: string | null; bn?: string | null } | null | undefined;
/** Only a text that exists in English can lack its Bengali. */
const lacks = (text: Text) => Boolean(text?.en?.trim()) && !text?.bn?.trim();

function group<T extends { _id: Types.ObjectId }>(
  title: string,
  rows: T[],
  name: (row: T) => string,
  href: ((row: T) => string) | null,
  texts: (row: T) => Record<string, Text | Text[]>,
): TranslationGroup {
  const gaps = rows.flatMap((row) => {
    const missing = Object.entries(texts(row)).flatMap(([label, text]) => ([text].flat().some(lacks) ? [label] : []));
    return missing.length > 0 ? [{ id: row._id.toHexString(), name: name(row), missing, href: href?.(row) ?? null }] : [];
  });
  return { title, total: rows.length, gaps };
}

/** Bengali translation gaps (ADM-07.T) in everything the owner writes and customers can read. */
export async function listTranslationGaps(owner: BusinessContext): Promise<TranslationGroup[]> {
  await connectDb();
  const [business, settings, categories, services, prices, dishCategories, dishes, menus, zones, discounts, eventTypes] = await Promise.all([
    Business.findById(owner.businessId).lean(),
    Settings.findOne({ businessId: owner.businessId }).lean(),
    scoped(ServiceCategory, owner).find().sort({ order: 1 }),
    scoped(Service, owner).find().sort({ order: 1 }),
    scoped(ServicePricingRule, owner).find(),
    scoped(MenuCategory, owner).find().sort({ order: 1 }),
    scoped(MenuItem, owner).find().sort({ nameEn: 1 }),
    scoped(MenuTemplate, owner).find(),
    scoped(ServiceZone, owner).find().sort({ order: 1 }),
    scoped(Discount, owner).find(),
    scoped(EventType, owner).find().sort({ order: 1 }),
  ]);
  const id = (row: { _id: Types.ObjectId }) => row._id.toHexString();
  const serviceName = new Map(services.map((s) => [id(s), s.name!.en]));
  // The prices of an archived service are not shown to anybody.
  const shownPrices = prices.filter((p) => serviceName.has(p.serviceId.toHexString()));
  return [
    group("Business Profile", business ? [business] : [], () => "Business Profile", () => "/admin/business-profile", (b) => ({
      Name: b.name,
      Address: b.address,
    })),
    group("Tax", settings ? [settings] : [], () => "Name on estimates", () => "/admin/pricing?view=tax", (s) => ({ Name: s.tax?.label })),
    group("Planning timeline", settings ? [settings] : [], () => "Steps of the planning timeline", () => "/admin/settings/timeline", (s) => ({ Steps: s.defaultTimeline.map((step) => step.title) })),
    group("Service categories", categories, (c) => c.name!.en, (c) => `/admin/service-categories/${id(c)}`, (c) => ({
      Name: c.name,
      "Short text": c.summary,
    })),
    group("Services", services, (s) => s.name!.en, (s) => `/admin/services/${id(s)}`, (s) => ({
      Name: s.name,
      "Short text": s.description,
      "More details": s.details,
      "What is included": s.includedItems as Text[],
      Availability: s.availabilityNote,
    })),
    group(
      "Service prices",
      shownPrices,
      (p) => `${serviceName.get(p.serviceId.toHexString())}: ${p.name.en || "price"}`,
      (p) => `/admin/services/${p.serviceId.toHexString()}/prices/${id(p)}`,
      (p) => ({ Name: p.name, Unit: p.unitLabel, "Additional charge": p.additionalChargesLabel }),
    ),
    group("Dish categories", dishCategories, (c) => c.name.en, () => "/admin/catering/dish-categories", (c) => ({ Name: c.name })),
    group("Dishes", dishes, (d) => d.nameEn, (d) => `/admin/catering/dishes/${id(d)}`, (d) => ({
      Name: { en: d.nameEn, bn: d.nameBn },
      Description: d.description,
    })),
    group("Menus", menus, (m) => m.name.en, (m) => `/admin/menus/${id(m)}`, (m) => ({
      Name: m.name,
      Description: m.description,
      "Titles in the menu": m.sections.map((s) => s.title),
      Notes: m.sections.flatMap((s) => s.slots.map((slot) => slot.note)),
    })),
    group("Areas", zones, (z) => z.name.en, (z) => `/admin/pricing/zones/${id(z)}`, (z) => ({ Name: z.name, Places: z.localities })),
    group("Discounts", discounts, (d) => d.name.en, (d) => `/admin/pricing/discounts/${id(d)}`, (d) => ({ Name: d.name })),
    group("Kinds of event", eventTypes, (e) => e.name!.en, null, (e) => ({ Name: e.name })),
  ];
}
