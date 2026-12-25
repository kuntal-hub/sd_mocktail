import { Types } from "mongoose";
import { fromPriceOf } from "@/core/pricing";
import { toLocalDate } from "@/core/dates";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { escapeRegExp } from "@/lib/sanitize";
import { publicMediaUrls } from "@/modules/media/queries";
import { ServiceZone } from "@/modules/pricing/model";
import { engineRule } from "@/modules/pricing/rule-fields";
import { rupeesText, ruleForm } from "@/modules/pricing/rule-input";
import { ruleText } from "@/modules/pricing/rule-text";
import type { ServiceStatus } from "./constants";
import { Service, ServiceCategory, ServicePricingRule, type ServicePricingRuleDoc } from "./model";
import type { CategoryInput, ServiceForm, ServicePriceForm } from "./schema";

/* For the owner's screens only: these results may hold costs. Never return them to anyone else. */

export interface CategoryNode {
  id: string;
  name: string;
  nameBn: string;
  active: boolean;
  services: number;
  children: CategoryNode[];
}

export async function listCategoryTree(owner: BusinessContext): Promise<CategoryNode[]> {
  await connectDb();
  const [rows, services] = await Promise.all([
    scoped(ServiceCategory, owner).find().sort({ order: 1, _id: 1 }),
    scoped(Service, owner).find(),
  ]);
  const node = (r: (typeof rows)[number]): CategoryNode => ({
    id: r._id.toHexString(),
    name: r.name?.en ?? "",
    nameBn: r.name?.bn ?? "",
    active: r.active,
    services: services.filter((s) => (r.parentId ? s.subcategoryId : s.categoryId)?.equals(r._id)).length,
    children: rows.filter((c) => c.parentId?.equals(r._id)).map(node),
  });
  return rows.filter((r) => !r.parentId).map(node);
}

export async function listArchivedCategories(owner: BusinessContext): Promise<{ id: string; name: string }[]> {
  await connectDb();
  const rows = await scoped(ServiceCategory, owner).find({ archivedAt: { $ne: null } });
  return rows.map((r) => ({ id: r._id.toHexString(), name: r.name?.en ?? "" }));
}

export type CategoryRecord = CategoryInput & { parentName: string | null; empty: boolean };

export async function getCategoryRecord(owner: BusinessContext, id: string): Promise<CategoryRecord | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDb();
  const row = await scoped(ServiceCategory, owner).findById(id);
  if (!row) return null;
  const [parent, child, service] = await Promise.all([
    row.parentId ? scoped(ServiceCategory, owner).findById(row.parentId) : null,
    scoped(ServiceCategory, owner).exists({ parentId: row._id }),
    scoped(Service, owner).exists({ $or: [{ categoryId: row._id }, { subcategoryId: row._id }] }),
  ]);
  return {
    id,
    parentId: row.parentId?.toHexString() ?? "",
    parentName: parent?.name?.en ?? null,
    empty: !child && !service,
    version: row.version,
    nameEn: row.name?.en ?? "",
    nameBn: row.name?.bn ?? "",
    summaryEn: row.summary?.en ?? "",
    summaryBn: row.summary?.bn ?? "",
    active: row.active,
  };
}

/** For choosing where a service belongs. */
export async function listCategoryOptions(owner: BusinessContext) {
  return (await listCategoryTree(owner)).map(({ id, name, children }) => ({
    id,
    name,
    children: children.map((c) => ({ id: c.id, name: c.name })),
  }));
}

export interface ServiceRow {
  id: string;
  name: string;
  category: string;
  status: ServiceStatus;
  featured: boolean;
  popular: boolean;
  imageUrl: string | null;
  /** From the active prices; null = Price on Request */
  fromPaise: number | null;
  prices: number;
}

export async function listServices(
  owner: BusinessContext,
  { q, status, categoryId }: { q: string; status: ServiceStatus | null; categoryId: string },
): Promise<ServiceRow[]> {
  await connectDb();
  const words = q ? { $regex: escapeRegExp(q), $options: "i" } : null;
  const [categories, rows, rules] = await Promise.all([
    scoped(ServiceCategory, owner).find().sort({ order: 1, _id: 1 }),
    scoped(Service, owner, { includeArchived: status === "archived" })
      .find({
        ...(status ? { status } : {}),
        ...(categoryId && Types.ObjectId.isValid(categoryId) ? { categoryId: new Types.ObjectId(categoryId) } : {}),
        ...(words ? { $or: [{ "name.en": words }, { "name.bn": words }] } : {}),
      })
      .sort({ order: 1, _id: 1 }),
    scoped(ServicePricingRule, owner).find({ active: true }),
  ]);
  const place = new Map(categories.map((c, i) => [c._id.toHexString(), { i, name: c.name?.en ?? "" }]));
  const urls = await publicMediaUrls(owner, rows.flatMap((r) => r.imageAssetIds[0] ?? []));
  const today = toLocalDate();
  return rows
    .map((r) => {
      const mine = rules.filter((p) => p.serviceId.equals(r._id) && !p.isOption);
      return {
        id: r._id.toHexString(),
        name: r.name?.en ?? "",
        category: place.get(r.categoryId.toHexString())?.name ?? "",
        position: place.get(r.categoryId.toHexString())?.i ?? 999,
        status: r.status,
        featured: r.featured,
        popular: r.popular,
        imageUrl: (r.imageAssetIds[0] && urls.get(r.imageAssetIds[0].toHexString())) || null,
        fromPaise:
          fromPriceOf(
            mine.map((p) => ({
              ...engineRule(p, "price", p.sellingPaise),
              additionalPaise: p.additionalChargesPaise,
              validTo: p.validTo,
              isDefault: p.isDefault,
            })),
            today,
          )?.paise ?? null,
        prices: mine.length,
      };
    })
    .sort((a, b) => a.position - b.position)
    .map(({ position: _position, ...row }) => row);
}

export interface ServiceRecord {
  form: ServiceForm;
  slug: string;
  categorySlug: string;
  status: ServiceStatus;
  images: { id: string; url: string }[];
  /** `summary` says the price in one line: "₹800 for every 25 guests" */
  prices: (ServicePriceForm & { summary: string; additionalPaise: number | null })[];
}

export async function getServiceRecord(owner: BusinessContext, id: string): Promise<ServiceRecord | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDb();
  const row = await scoped(Service, owner, { includeArchived: true }).findById(id);
  if (!row) return null;
  const [category, rules, urls] = await Promise.all([
    scoped(ServiceCategory, owner, { includeArchived: true }).findById(row.categoryId),
    scoped(ServicePricingRule, owner).find({ serviceId: row._id }).sort({ isDefault: -1, isOption: 1, _id: 1 }),
    publicMediaUrls(owner, row.imageAssetIds),
  ]);
  return {
    slug: row.slug,
    categorySlug: category?.slug ?? "",
    status: row.status,
    images: row.imageAssetIds.flatMap((i) => {
      const url = urls.get(i.toHexString());
      return url ? [{ id: i.toHexString(), url }] : [];
    }),
    prices: rules.map((r) => ({ ...priceForm(r), summary: ruleText(r), additionalPaise: r.additionalChargesPaise })),
    form: {
      id,
      version: row.version,
      categoryId: row.categoryId.toHexString(),
      subcategoryId: row.subcategoryId?.toHexString() ?? "",
      nameEn: row.name?.en ?? "",
      nameBn: row.name?.bn ?? "",
      descriptionEn: row.description?.en ?? "",
      descriptionBn: row.description?.bn ?? "",
      detailsEn: row.details?.en ?? "",
      detailsBn: row.details?.bn ?? "",
      availabilityEn: row.availabilityNote?.en ?? "",
      availabilityBn: row.availabilityNote?.bn ?? "",
      includedItems: row.includedItems.map((i) => ({ en: i.en, bn: i.bn ?? "" })),
      zoneIds: row.zoneIds.map((z) => z.toHexString()),
      featured: row.featured,
      popular: row.popular,
      fulfilment: row.fulfilment,
    },
  };
}

function priceForm(r: ServicePricingRuleDoc): ServicePriceForm {
  return {
    id: r._id.toHexString(),
    serviceId: r.serviceId.toHexString(),
    version: r.version,
    kind: r.isOption ? "option" : r.isDefault ? "main" : "other",
    nameEn: r.name.en ?? "",
    nameBn: r.name.bn ?? "",
    unitEn: r.unitLabel.en ?? "",
    unitBn: r.unitLabel.bn ?? "",
    rule: ruleForm({ ...r, costPaise: r.internalCostPaise }),
    vendorRate: rupeesText(r.vendorRatePaise),
    additional: rupeesText(r.additionalChargesPaise),
    additionalLabelEn: r.additionalChargesLabel.en ?? "",
    additionalLabelBn: r.additionalChargesLabel.bn ?? "",
    validFrom: r.validFrom ?? "",
    validTo: r.validTo ?? "",
    active: r.active,
  };
}

/** Every price of every service, for the overview in Pricing Management. */
export async function listAllServicePrices(owner: BusinessContext) {
  await connectDb();
  const [services, rules] = await Promise.all([
    scoped(Service, owner).find().sort({ "name.en": 1 }),
    scoped(ServicePricingRule, owner).find().sort({ isDefault: -1, isOption: 1, _id: 1 }),
  ]);
  return services.map((s) => ({
    id: s._id.toHexString(),
    name: s.name?.en ?? "",
    status: s.status,
    prices: rules
      .filter((r) => r.serviceId.equals(s._id))
      .map((r) => ({
        id: r._id.toHexString(),
        name: r.name.en ?? "",
        type: r.type,
        isDefault: r.isDefault,
        isOption: r.isOption,
        active: r.active,
        perNGuests: r.perNGuests,
        sellingPaise: r.sellingPaise,
        tiers: r.tiers.map((t) => ({ min: t.min, max: t.max, sellingPaise: t.sellingPaise })),
        internalCostPaise: r.internalCostPaise,
        vendorRatePaise: r.vendorRatePaise,
      })),
  }));
}
export type ServicePriceOverview = Awaited<ReturnType<typeof listAllServicePrices>>[number];

/** For the "areas" choice on a service. */
export async function listZoneOptions(owner: BusinessContext): Promise<{ id: string; name: string }[]> {
  await connectDb();
  const rows = await scoped(ServiceZone, owner).find().sort({ order: 1, _id: 1 });
  return rows.map((z) => ({ id: z._id.toHexString(), name: z.name.en }));
}
