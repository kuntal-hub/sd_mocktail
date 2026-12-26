import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import type { Paise } from "@/core/money";
import { CATERING_TYPES, type CateringType, COMPONENT_KEYS, type ComponentKey, QUANTITY_RULE_TYPES } from "@/core/pricing";
import { checkPackage, type PackageCheck } from "@/core/pricing/package-check";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { EventType, Service, ServicePricingRule } from "@/modules/catalog/model";
import { publicMediaUrls } from "@/modules/media/queries";
import { sectionsToForm } from "@/modules/menus/form-sections";
import { Discount } from "@/modules/pricing/model";
import { getCostConfig, getPricingConfig } from "@/modules/pricing/queries";
import { countText, rupeesText } from "@/modules/pricing/rule-input";
import { packageToPrice } from "./base";
import type { PackageCategory, PackageStatus } from "./constants";
import { copyOf, rulesOf } from "./copy";
import { Package, type PackageDoc } from "./model";
import type { PackageForm } from "./schema";

/* The owner's view of packages, costs included. Nothing here may reach a page outside /admin. */

export interface PackageRow {
  id: string;
  name: string;
  category: PackageCategory;
  status: PackageStatus;
  featured: boolean;
  guests: number;
  pricePaise: Paise | null;
  belowCost: boolean;
}

export async function listPackages(owner: BusinessContext, status: PackageStatus | null): Promise<PackageRow[]> {
  await connectDb();
  const [rows, prices, costs] = await Promise.all([
    scoped(Package, owner, { includeArchived: status === "archived" })
      .find(status ? { status } : {})
      .sort({ featured: -1, "name.en": 1 }),
    getPricingConfig(owner),
    getCostConfig(owner),
  ]);
  return Promise.all(
    rows.map(async (r) => ({
      id: r._id.toHexString(),
      name: r.name.en,
      category: r.category,
      status: r.status,
      featured: r.featured,
      guests: r.baseSet.guestCount,
      pricePaise: r.basePricePaise,
      belowCost: (await checkOf(owner, r, prices, costs)).belowCost,
    })),
  );
}

async function checkOf(
  owner: BusinessContext,
  row: PackageDoc,
  prices: Awaited<ReturnType<typeof getPricingConfig>>,
  costs: Awaited<ReturnType<typeof getCostConfig>>,
): Promise<PackageCheck> {
  const pkg = packageToPrice(await copyOf(owner, row._id.toHexString(), row));
  return checkPackage(prices, costs, pkg, {
    guests: row.baseSet.guestCount,
    today: toLocalDate(),
    catering: pkg.base.catering,
    services: pkg.base.services,
  });
}

export interface PackageRecord {
  form: PackageForm;
  slug: string;
  status: PackageStatus;
  isCateringBase: boolean;
  images: { id: string; url: string }[];
  check: PackageCheck;
  /** A special rate was entered, but there is no normal rate to compare it with yet. */
  specialRateWaits: boolean;
}

export async function getPackageRecord(owner: BusinessContext, id: string): Promise<PackageRecord | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDb();
  const row = await scoped(Package, owner, { includeArchived: true }).findById(id);
  if (!row) return null;
  const [prices, costs, urls] = await Promise.all([getPricingConfig(owner), getCostConfig(owner), publicMediaUrls(owner, row.imageAssetIds)]);
  const { baseSet: set } = row;
  return {
    slug: row.slug,
    status: row.status,
    isCateringBase: row.isCateringBase,
    images: row.imageAssetIds.flatMap((asset) => {
      const url = urls.get(asset.toHexString());
      return url ? [{ id: asset.toHexString(), url }] : [];
    }),
    check: await checkOf(owner, row, prices, costs),
    specialRateWaits: row.specialPerPlatePaise !== null && row.offsetConfigVersion === "",
    form: {
      id,
      version: row.version,
      nameEn: row.name.en,
      nameBn: row.name.bn ?? "",
      descriptionEn: row.description.en ?? "",
      descriptionBn: row.description.bn ?? "",
      category: row.category,
      eventTypeIds: row.eventTypeIds.map(String),
      featured: row.featured,
      basePrice: rupeesText(row.basePricePaise),
      specialPerPlate: rupeesText(row.specialPerPlatePaise),
      includedServiceValue: rupeesText(row.includedServiceValuePaise),
      discountIds: row.discountIds.map(String),
      cateringType: set.cateringType,
      guests: String(set.guestCount),
      minGuests: countText(row.guestCapacity.min),
      maxGuests: countText(row.guestCapacity.max),
      sections: sectionsToForm(set.menu.sections),
      components: set.components.map((c) => ({ key: c.key, qty: countText(c.qty) })),
      services: set.services.map((s) => ({
        serviceId: s.serviceId.toHexString(),
        ruleId: s.ruleId?.toHexString() ?? "",
        qty: countText(s.qty),
        required: s.required,
      })),
      addOnIds: row.addOnIds.map(String),
      inclusions: row.inclusions.map((i) => ({ en: i.en, bn: i.bn ?? "" })),
      exclusions: row.exclusions.map((i) => ({ en: i.en, bn: i.bn ?? "" })),
      termsEn: row.terms.en ?? "",
      termsBn: row.terms.bn ?? "",
      parts: rulesOf(row.customisation),
    },
  };
}

export const NEW_PACKAGE: PackageForm = {
  id: "",
  version: 0,
  nameEn: "",
  nameBn: "",
  descriptionEn: "",
  descriptionBn: "",
  category: "basic",
  eventTypeIds: [],
  featured: false,
  basePrice: "",
  specialPerPlate: "",
  includedServiceValue: "",
  discountIds: [],
  cateringType: "COMPLETE",
  guests: "100",
  minGuests: "",
  maxGuests: "",
  sections: [],
  components: [],
  services: [],
  addOnIds: [],
  inclusions: [],
  exclusions: [],
  termsEn: "",
  termsBn: "",
  parts: { menu: true, premium: true, cateringType: true, guests: true, services: true, decorationTheme: true },
};

export interface ServiceOption {
  id: string;
  name: string;
  usable: boolean;
  rules: { id: string; name: string; needsQuantity: boolean; isMain: boolean }[];
}
export interface PackageFormChoices {
  eventTypes: { id: string; name: string }[];
  discounts: { id: string; name: string }[];
  services: ServiceOption[];
  /** For every catering type the extras that can be added to it */
  extras: Record<CateringType, { key: ComponentKey; needsQuantity: boolean }[]>;
}

export async function getPackageFormChoices(owner: BusinessContext): Promise<PackageFormChoices> {
  await connectDb();
  const [eventTypes, discounts, services, rules, config] = await Promise.all([
    scoped(EventType, owner).find({ active: true }).sort({ order: 1 }),
    scoped(Discount, owner).find({ active: true }).sort({ "name.en": 1 }),
    scoped(Service, owner).find({}).sort({ "name.en": 1 }),
    scoped(ServicePricingRule, owner).find({ active: true }).sort({ isDefault: -1, _id: 1 }),
    getPricingConfig(owner),
  ]);
  const named = (r: { _id: Types.ObjectId; name?: { en: string } | null }) => ({ id: r._id.toHexString(), name: r.name?.en ?? "" });
  return {
    eventTypes: eventTypes.map(named),
    discounts: discounts.map(named),
    services: services.map((s) => ({
      ...named(s),
      usable: s.status === "active",
      rules: rules
        .filter((r) => r.serviceId.equals(s._id))
        .map((r) => ({
          id: r._id.toHexString(),
          name: r.name.en || (r.isDefault ? "Main price" : "Another price"),
          needsQuantity: QUANTITY_RULE_TYPES.includes(r.type),
          isMain: r.isDefault,
        })),
    })),
    extras: Object.fromEntries(
      CATERING_TYPES.map((type) => [
        type,
        COMPONENT_KEYS.flatMap((key) => {
          const { mode, rule } = config.catering.types[type].components[key];
          return mode === "optional" ? [{ key, needsQuantity: QUANTITY_RULE_TYPES.includes(rule.type) }] : [];
        }),
      ]),
    ) as PackageFormChoices["extras"],
  };
}
