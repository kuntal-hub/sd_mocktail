import { Types } from "mongoose";
import { EVENT_TYPE_KEYS } from "@/components/brand/illustrations/event-types";
import { SERVICE_KEYS } from "@/core/service-types";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { searchKey } from "@/lib/sanitize";
import { publicMediaUrls } from "@/modules/media/queries";
import {
  type PublicCategory,
  type PublicEventType,
  type PublicService,
  type PublicServiceDetail,
  type PublicSubcategory,
  text2,
} from "./dto";
import { EventType, Service, ServiceCategory, type ServiceCategoryDoc } from "./model";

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
  const [categoryRows, serviceRows] = await Promise.all([
    scoped(ServiceCategory, ctx).find({ active: true }).sort({ order: 1, _id: 1 }),
    scoped(Service, ctx).find({ status: "active" }).sort({ order: 1, _id: 1 }),
  ]);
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
          // No pricing rules exist yet, so every price is on request (never 0, never a guess).
          fromPrice: { status: "ON_REQUEST" },
          fromPriceUnit: "FIXED",
          additionalOptions: s.additionalOptions.map((o) => ({
            key: o.key,
            name: text2(o.name),
            price: { status: "ON_REQUEST" as const },
          })),
          zones: [],
          prices: [],
        };
      }),
  );
  return { categories, services };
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
