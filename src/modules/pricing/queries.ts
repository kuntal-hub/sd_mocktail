import { Types } from "mongoose";
import { notFound } from "@/core/errors";
import { sum } from "@/core/money";
import {
  CATERING_TYPES,
  type CateringType,
  type CateringTypeConfig,
  COMPONENT_KEYS,
  type PricingConfig,
  type PricingDish,
  type PricingService,
  type PricingZone,
} from "@/core/pricing";
import type { CostConfig } from "@/core/pricing/cost";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Business, Settings } from "@/modules/business/model";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { Service, ServicePricingRule, type ServicePricingRuleDoc } from "@/modules/catalog/model";
import { currentCateringConfig } from "@/modules/catering/queries";
import { MenuItem } from "@/modules/food/model";
import { Discount, type DiscountDoc, ServiceZone } from "./model";
import { EMPTY_RULE, engineRule, type Side, storedRuleFor } from "./rule-fields";

/**
 * The engine's configuration from the database. `side` "price" is what customers pay; "cost" has the
 * same shape with the owner's costs in it. Every field is listed by hand, so the price side cannot
 * pick up a cost (SEC-03; tests/security/forbidden-pricing.test.ts).
 */
async function buildConfig(ctx: BusinessContext, side: Side): Promise<PricingConfig> {
  await connectDb();
  const [business, settings, catering, dishes, services, rules, zones, discounts] = await Promise.all([
    Business.findById(ctx.businessId, { pricingRevision: 1 }).lean(),
    Settings.findOne({ businessId: ctx.businessId }, { tax: 1 }).lean(),
    currentCateringConfig(ctx),
    scoped(MenuItem, ctx).find({ active: true, available: true }),
    scoped(Service, ctx).find({ status: "active" }),
    scoped(ServicePricingRule, ctx).find({ active: true }).sort({ isDefault: -1, _id: 1 }),
    scoped(ServiceZone, ctx).find({ active: true }).sort({ order: 1, _id: 1 }),
    scoped(Discount, ctx).find({ active: true, automatic: true }),
  ]);
  if (!business) throw notFound();
  const tax = settings?.tax;
  const byId = <T extends { id: string }>(items: T[]) => Object.fromEntries(items.map((i) => [i.id, i]));

  const typeConfig = (type: CateringType): CateringTypeConfig => {
    const { enabled, servingMode, cells, components } = catering.types[type];
    return {
      enabled,
      servingMode,
      cells: cells.map((c) => ({
        itemSlabKey: c.itemSlabKey,
        guestSlabKey: c.guestSlabKey,
        sellingPaise: side === "price" ? c.sellingPaise : c.costPaise,
      })),
      components: Object.fromEntries(
        COMPONENT_KEYS.map((key) => [key, { mode: components[key].mode, rule: storedRuleFor(components[key].rule, side) }]),
      ) as CateringTypeConfig["components"],
    };
  };
  const slab = (s: { key: string; min: number; max: number | null }) => ({ key: s.key, min: s.min, max: s.max });

  return {
    version: `C${catering.versionNo}.P${business.pricingRevision}`,
    catering: {
      itemSlabs: catering.itemSlabs.map(slab),
      guestSlabs: catering.guestSlabs.map(slab),
      types: Object.fromEntries(CATERING_TYPES.map((t) => [t, typeConfig(t)])) as Record<CateringType, CateringTypeConfig>,
    },
    dishes: byId(
      dishes.map((d): PricingDish => {
        const premium = d.tier === "premium" && !d.isLiveCounter;
        return {
          id: d._id.toHexString(),
          name: text2({ en: d.nameEn, bn: d.nameBn }),
          premium,
          // The plate rate's cost covers an ordinary dish; a premium one costs its own amount on top.
          surchargePaise: premium ? (side === "price" ? d.premiumSurchargePaise : d.internalCostPaise) : null,
          countsTowardSlab: d.countsTowardSlab,
          counterRule: d.isLiveCounter ? storedRuleFor(d.counterRule ?? EMPTY_RULE, side) : null,
        };
      }),
    ),
    services: byId(
      services.map((s): PricingService => ({
        id: s._id.toHexString(),
        name: text2(s.name),
        rules: rules.filter((r) => r.serviceId.equals(s._id)).map((r) => serviceRule(r, side)),
      })),
    ),
    zones: byId(
      zones.map((z): PricingZone => ({
        id: z._id.toHexString(),
        name: text2(z.name),
        transportRule: z.transportRule ? storedRuleFor(z.transportRule, side) : null,
      })),
    ),
    discounts:
      side === "cost"
        ? []
        : discounts.map(engineDiscount),
    tax: {
      enabled: side === "price" && (tax?.enabled ?? false),
      rateBp: tax?.rateBp ?? 0,
      pricesIncludeTax: tax?.pricesIncludeTax ?? false,
      label: tax?.label?.en ? text2(tax.label) : { en: "GST", bn: "জিএসটি" },
    },
  };
}

/** An offer as the engine takes it; also for the offers attached to a package. */
export const engineDiscount = (d: DiscountDoc): PricingConfig["discounts"][number] => ({
  id: d._id.toHexString(),
  name: text2(d.name),
  kind: d.kind,
  valueBp: d.valueBp,
  valuePaise: d.valuePaise,
  capPaise: d.capPaise,
  minOrderPaise: d.minOrderPaise,
  validFrom: d.validFrom,
  validTo: d.validTo,
  eventTypeIds: d.eventTypeIds.map((id) => id.toHexString()),
});

function serviceRule(r: ServicePricingRuleDoc, side: Side): PricingService["rules"][number] {
  const entered = [r.internalCostPaise, r.vendorRatePaise].filter((p) => p !== null);
  // The service costs the team's own work plus what its vendor asks; empty only when both are.
  const amount = side === "price" ? r.sellingPaise : entered.length > 0 ? sum(entered) : null;
  return {
    ...engineRule(r, side, amount),
    id: r._id.toHexString(),
    name: text2(r.name),
    isDefault: r.isDefault,
    additionalPaise: side === "price" ? r.additionalChargesPaise : null,
    additionalLabel: r.additionalChargesLabel.en ? text2(r.additionalChargesLabel) : null,
    validFrom: r.validFrom,
    validTo: r.validTo,
  };
}

/** For browsers (previews) and public pages: selling prices only, cached until a price changes. */
export async function getPublicPricingConfig(ctx: BusinessContext): Promise<PricingConfig> {
  return cachedConfig(ctx.businessId.toHexString());
}

async function cachedConfig(businessId: string): Promise<PricingConfig> {
  "use cache";
  publicCache("pricing", "catalog", "menus", "zones");
  return buildConfig({ businessId: new Types.ObjectId(businessId) }, "price");
}

/** For actions that save a price: always read fresh. The result of the engine with this one wins (§9.1). */
export const getPricingConfig = (ctx: BusinessContext): Promise<PricingConfig> => buildConfig(ctx, "price");

/** Owner only: give it to costOf() from core/pricing/cost. Never return it, or anything from it, to others. */
export const getCostConfig = (owner: BusinessContext): Promise<CostConfig> => buildConfig(owner, "cost");

// --- Service areas (PUB-12) ---

export interface PublicZone {
  id: string;
  slug: string;
  name: Text2;
  localities: Text2[];
  pinCodes: string[];
}

/** Areas the owner shows on the website, in order. Transport prices are not part of it. */
export async function listPublicZones(ctx: BusinessContext): Promise<PublicZone[]> {
  return cachedZones(ctx.businessId.toHexString());
}

async function cachedZones(businessId: string): Promise<PublicZone[]> {
  "use cache";
  publicCache("zones");
  await connectDb();
  const rows = await scoped(ServiceZone, { businessId: new Types.ObjectId(businessId) })
    .find({ active: true, showPublicly: true })
    .sort({ order: 1, _id: 1 });
  return rows.map((z) => ({
    id: z._id.toHexString(),
    slug: z.slug,
    name: text2(z.name),
    localities: z.localities.map(text2),
    pinCodes: [...z.pinCodes],
  }));
}
