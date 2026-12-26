import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import type { Paise } from "@/core/money";
import type { CateringType, PriceResult } from "@/core/pricing";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import type { PublicEventType, Text2 } from "@/modules/catalog/dto";
import { text2 } from "@/modules/catalog/dto";
import { listEventTypes, listPublicServices } from "@/modules/catalog/queries";
import { getPictures, type Picture } from "@/modules/media/queries";
import { priceDraft } from "@/modules/menus/draft";
import { countPlaces } from "@/modules/menus/edit";
import { type MenuWords, menuWords } from "@/modules/menus/queries";
import { getPublicPricingConfig } from "@/modules/pricing/queries";
import { draftFromBase, type PackageCopy, packageToPrice } from "./base";
import { PACKAGE_PARTS, type PackageCategory, type PackagePart } from "./constants";
import { copyOf } from "./copy";
import { Package } from "./model";

/* What everyone may see of the packages on the website. Fields are listed by hand (SEC-03). */

export interface PublicPackage {
  id: string;
  slug: string;
  name: Text2;
  description: Text2;
  category: PackageCategory;
  /** Empty = suits every occasion */
  eventTypes: PublicEventType[];
  images: Picture[];
  featured: boolean;
  /** Nothing but catering in it */
  cateringOnly: boolean;
  cateringType: CateringType;
  /** The number of guests the price is for */
  guests: number;
  minGuests: number | null;
  maxGuests: number | null;
  /** Today's price of the unchanged package, offers and tax included */
  price: Pick<PriceResult, "status" | "totalPaise">;
  servicesValuePaise: Paise | null;
  dishes: number;
  /** The menu to read, with every dish a place lets people choose from */
  menu: MenuWords[];
  /** What a customer may change (PKG-04) */
  changeable: PackagePart[];
  services: { id: string; name: Text2; required: boolean }[];
  suggested: { id: string; slug: string; categorySlug: string; name: Text2 }[];
  inclusions: Text2[];
  exclusions: Text2[];
  terms: Text2;
}

interface Offered extends PublicPackage {
  copy: PackageCopy;
}

async function offeredPackages(businessId: string): Promise<Offered[]> {
  "use cache";
  publicCache("packages", "pricing", "catalog", "menus");
  await connectDb();
  const ctx: BusinessContext = { businessId: new Types.ObjectId(businessId) };
  const [rows, eventTypes, services, config] = await Promise.all([
    scoped(Package, ctx).find({ status: "active" }).sort({ featured: -1, basePricePaise: 1, _id: 1 }),
    listEventTypes(ctx),
    listPublicServices(ctx),
    getPublicPricingConfig(ctx),
  ]);
  const pictures = await getPictures(ctx, rows.flatMap((r) => r.imageAssetIds));
  const today = toLocalDate();
  return Promise.all(
    rows.map(async (r): Promise<Offered> => {
      const id = r._id.toHexString();
      const copy = await copyOf(ctx, id, r);
      const { base } = copy;
      const { status, totalPaise } = priceDraft(config, draftFromBase(base), today, packageToPrice(copy));
      return {
        id,
        slug: r.slug,
        name: text2(r.name),
        description: text2(r.description),
        category: r.category,
        eventTypes: eventTypes.filter((e) => r.eventTypeIds.some((x) => x.toHexString() === e.id)),
        images: r.imageAssetIds.flatMap((asset) => pictures.get(asset.toHexString()) ?? []),
        featured: r.featured,
        cateringOnly: base.services.length === 0,
        cateringType: base.cateringType,
        guests: base.guests,
        minGuests: copy.minGuests,
        maxGuests: copy.maxGuests,
        price: { status, totalPaise },
        servicesValuePaise: r.includedServiceValuePaise,
        dishes: countPlaces(base.sections),
        menu: await menuWords(ctx, base.sections, "offered"),
        changeable: PACKAGE_PARTS.filter((part) => copy.rules[part]),
        services: base.services.flatMap((s) => {
          const service = services.find((x) => x.id === s.serviceId);
          return service ? [{ id: service.id, name: service.name, required: s.required }] : [];
        }),
        suggested: r.addOnIds.flatMap((x) => {
          const s = services.find((y) => y.id === x.toHexString());
          return s ? [{ id: s.id, slug: s.slug, categorySlug: s.category.slug, name: s.name }] : [];
        }),
        inclusions: r.inclusions.map(text2),
        exclusions: r.exclusions.map(text2),
        terms: text2(r.terms),
        copy,
      };
    }),
  );
}

const publicPart = ({ copy: _copy, ...pkg }: Offered): PublicPackage => pkg;

/** Packages on the website: featured first, then by price. */
export async function listPublicPackages(ctx: BusinessContext): Promise<PublicPackage[]> {
  return (await offeredPackages(ctx.businessId.toHexString())).map(publicPart);
}

export async function getPublicPackage(ctx: BusinessContext, slug: string): Promise<PublicPackage | null> {
  const found = (await offeredPackages(ctx.businessId.toHexString())).find((p) => p.slug === slug);
  return found ? publicPart(found) : null;
}

/** What another package of the website needs to be priced beside this one. */
export interface OtherPackage {
  slug: string;
  name: Text2;
  copy: PackageCopy;
}
export async function listOtherPackages(ctx: BusinessContext, packageId: string): Promise<OtherPackage[]> {
  const offered = await offeredPackages(ctx.businessId.toHexString());
  return offered.filter((p) => p.id !== packageId).map(({ slug, name, copy }) => ({ slug, name, copy }));
}

/** For the customiser: the package with its rules and what the engine needs to price changes. */
export async function getPackageToCustomise(
  ctx: BusinessContext,
  slug: string,
): Promise<{ name: Text2; copy: PackageCopy; suggested: string[] } | null> {
  const found = (await offeredPackages(ctx.businessId.toHexString())).find((p) => p.slug === slug);
  return found ? { name: found.name, copy: found.copy, suggested: found.suggested.map((s) => s.id) } : null;
}
