import { Types } from "mongoose";
import { EVENT_TYPE_KEYS } from "@/components/brand/illustrations/event-types";
import { toLocalDate } from "@/core/dates";
import { fromPriceOf, ruleFromPrice } from "@/core/pricing";
import { SERVICE_KEYS } from "@/core/service-types";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { searchKey } from "@/lib/sanitize";
import { publicMediaUrls } from "@/modules/media/queries";
import { ServiceZone } from "@/modules/pricing/model";
import { engineRule } from "@/modules/pricing/rule-fields";
import { fromPriceView } from "@/modules/pricing/view";
import {
  type PublicCategory,
  type PublicEventType,
  type PublicService,
  type PublicServiceDetail,
  type PublicServicePrice,
  type PublicSubcategory,
  type Text2,
  text2,
} from "./dto";
import {
  EventType,
  Service,
  ServiceCategory,
  type ServiceCategoryDoc,
  ServicePricingRule,
  type ServicePricingRuleDoc,
} from "./model";

/*
 * Public reads. One cached copy of the whole public catalogue per business (a few dozen rows); every
 * function below picks from it, so typing in the search box never fills the cache.
 */

interface PublicCatalog {
  categories: PublicCategory[];
  services: PublicServiceDetail[];
}

async function publicCatalog(businessId: string): Promise<PublicCatalog> {
  "use cache";
  publicCache("catalog", "pricing", "zones");
  await connectDb();
  const ctx: BusinessContext = { businessId: new Types.ObjectId(businessId) };
  const [categoryRows, serviceRows, ruleRows, zoneRows] = await Promise.all([
    scoped(ServiceCategory, ctx).find({ active: true }).sort({ order: 1, _id: 1 }),
    scoped(Service, ctx).find({ status: "active" }).sort({ order: 1, _id: 1 }),
    scoped(ServicePricingRule, ctx).find({ active: true }).sort({ isDefault: -1, _id: 1 }),
    scoped(ServiceZone, ctx).find({ active: true, showPublicly: true }).sort({ order: 1, _id: 1 }),
  ]);
  const today = toLocalDate();
  const urls = await publicMediaUrls(ctx, [
    ...categoryRows.flatMap((c) => c.imageAssetId ?? []),
    ...serviceRows.flatMap((s) => s.imageAssetIds),
  ]);
  const categories = categoryRows
    .filter((c) => !c.parentId)
    .map((c) => ({
      ...toRef(c),
      summary: text2(c.summary),
      imageUrl: (c.imageAssetId && urls.get(c.imageAssetId.toHexString())) || null,
      illustrationKey: SERVICE_KEYS.find((key) => key === c.illustrationKey) ?? null,
      subcategories: categoryRows.filter((s) => s.parentId?.equals(c._id)).map(toRef),
    }));
  const services = categories.flatMap((category) =>
    serviceRows
      .filter((s) => s.categoryId.toHexString() === category.id)
      .map((s): PublicServiceDetail => {
        const imageUrls = s.imageAssetIds.flatMap((id) => urls.get(id.toHexString()) ?? []);
        const rules = ruleRows.filter((r) => r.serviceId.equals(s._id) && (!r.validTo || r.validTo >= today));
        const from = fromPriceOf(rules.filter((r) => !r.isOption).map(priceRule), today);
        return {
          id: s._id.toHexString(),
          slug: s.slug,
          category: { id: category.id, slug: category.slug, name: category.name },
          subcategory: category.subcategories.find((c) => c.id === s.subcategoryId?.toHexString()) ?? null,
          name: text2(s.name),
          description: text2(s.description),
          details: text2(s.details),
          imageUrl: imageUrls[0] ?? null,
          imageUrls,
          featured: s.featured,
          popular: s.popular,
          addOnKind: s.addOnKind ?? null,
          includedItems: s.includedItems.map(text2),
          availabilityNote: text2(s.availabilityNote),
          fromPrice: fromPriceView(from),
          fromPriceUnit: from?.unit ?? "FIXED",
          additionalOptions: rules.filter((r) => r.isOption).map(toPublicPrice),
          zones: zoneRows
            .filter((z) => s.zoneIds.some((id) => id.equals(z._id)))
            .map((z) => ({ slug: z.slug, name: text2(z.name) })),
          prices: rules.filter((r) => !r.isOption).map(toPublicPrice),
        };
      }),
  );
  return { categories, services };
}

/** The engine's view of a stored price. Costs stay behind: fields are listed by hand (SEC-03). */
const priceRule = (r: ServicePricingRuleDoc) => ({
  ...engineRule(r, "price", r.sellingPaise),
  additionalPaise: r.additionalChargesPaise,
  validFrom: r.validFrom,
  validTo: r.validTo,
  isDefault: r.isDefault,
});

function toPublicPrice(r: ServicePricingRuleDoc): PublicServicePrice {
  const from = ruleFromPrice(priceRule(r));
  return {
    id: r._id.toHexString(),
    name: text2(r.name),
    price: fromPriceView(from),
    unit: from?.unit ?? "FIXED",
    unitLabel: text2(r.unitLabel),
    startsAt: r.type === "CUSTOM" || r.type === "QUANTITY_TIERS" || r.type === "GUEST_TIERS",
  };
}

const toRef = (c: Pick<ServiceCategoryDoc, "_id" | "slug" | "name">): PublicSubcategory => ({
  id: c._id.toHexString(),
  slug: c.slug,
  name: text2(c.name),
});

/** Active categories in the owner's order, each with its active subcategories. */
export async function listPublicCategories(ctx: BusinessContext): Promise<PublicCategory[]> {
  return (await publicCatalog(ctx.businessId.toHexString())).categories;
}

export interface PublicServiceFilter {
  /** A category's or a subcategory's slug. */
  categorySlug?: string;
  /** Words to look for in the English and Bengali name, description and category. */
  q?: string;
  featured?: boolean;
  popular?: boolean;
}

/** Active services of active categories, in the owner's order. */
export async function listPublicServices(
  ctx: BusinessContext,
  filter: PublicServiceFilter = {},
): Promise<PublicService[]> {
  const { services } = await publicCatalog(ctx.businessId.toHexString());
  const words = searchKey(filter.q ?? "").split(" ").filter(Boolean);
  return services
    .filter(
      (s) =>
        (!filter.categorySlug || s.category.slug === filter.categorySlug || s.subcategory?.slug === filter.categorySlug) &&
        (filter.featured === undefined || s.featured === filter.featured) &&
        (filter.popular === undefined || s.popular === filter.popular) &&
        words.every((word) => searchText(s).includes(word)),
    )
    .map(toListItem);
}

const searchText = (s: PublicService) =>
  searchKey(
    [s.name, s.description, s.category.name, s.subcategory?.name].flatMap((t) => (t ? [t.en, t.bn] : [])).join(" "),
  );

const toListItem = (s: PublicServiceDetail): PublicService => ({
  id: s.id,
  slug: s.slug,
  category: s.category,
  subcategory: s.subcategory,
  name: s.name,
  description: s.description,
  imageUrl: s.imageUrl,
  featured: s.featured,
  popular: s.popular,
  addOnKind: s.addOnKind,
  fromPrice: s.fromPrice,
  fromPriceUnit: s.fromPriceUnit,
});

/** One active service by its address, or null (also when the category in the address is another one). */
export async function getPublicService(
  ctx: BusinessContext,
  categorySlug: string,
  serviceSlug: string,
): Promise<PublicServiceDetail | null> {
  const { services } = await publicCatalog(ctx.businessId.toHexString());
  return services.find((s) => s.slug === serviceSlug && s.category.slug === categorySlug) ?? null;
}

export async function listEventTypes(ctx: BusinessContext): Promise<PublicEventType[]> {
  return cachedEventTypes(ctx.businessId.toHexString());
}

async function cachedEventTypes(businessId: string): Promise<PublicEventType[]> {
  "use cache";
  publicCache("catalog");
  await connectDb();
  const rows = await scoped(EventType, { businessId: new Types.ObjectId(businessId) })
    .find({ active: true })
    .sort({ order: 1, _id: 1 });
  return rows.map((r) => ({
    id: r._id.toHexString(),
    slug: r.slug,
    name: text2(r.name),
    illustrationKey: EVENT_TYPE_KEYS.find((key) => key === r.illustrationKey) ?? null,
  }));
}

// --- For drafts (SRV-07) ---

export interface ServiceReplacement {
  id: string;
  name: Text2;
  /** Active services of the same kind to offer instead: first the same subcategory, then the category. */
  alternatives: PublicService[];
}

/**
 * Which of these services can no longer be booked, with alternatives, for the notice in a draft.
 * Services that never existed here are left out.
 */
export async function listServiceReplacements(ctx: BusinessContext, serviceIds: string[]): Promise<ServiceReplacement[]> {
  const { services } = await publicCatalog(ctx.businessId.toHexString());
  const gone = serviceIds.filter((id) => Types.ObjectId.isValid(id) && !services.some((s) => s.id === id));
  if (gone.length === 0) return [];
  await connectDb();
  const rows = await scoped(Service, ctx, { includeArchived: true }).find({ _id: { $in: gone } });
  return rows.map((row) => {
    const sameKind = (s: PublicService) => s.subcategory !== null && s.subcategory.id === row.subcategoryId?.toHexString();
    const near = services.filter((s) => s.category.id === row.categoryId.toHexString()).map(toListItem);
    return {
      id: row._id.toHexString(),
      name: text2(row.name),
      alternatives: [...near.filter(sameKind), ...near.filter((s) => !sameKind(s))].slice(0, 3),
    };
  });
}
