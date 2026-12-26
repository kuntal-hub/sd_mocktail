import { Types } from "mongoose";
import type { CateringType } from "@/core/pricing";
import type { BusinessContext } from "@/lib/db/scoped";
import { Business, Settings } from "@/modules/business/model";
import { EventType, Service, ServiceCategory, ServicePricingRule } from "@/modules/catalog/model";
import type { ServicePriceForm } from "@/modules/catalog/schema";
import { CateringConfigVersion } from "@/modules/catering/model";
import type { CateringRatesForm } from "@/modules/catering/schema";
import { MenuCategory, MenuItem } from "@/modules/food/model";
import { MenuTemplate } from "@/modules/menus/model";
import { Package } from "@/modules/packages/model";
import { Discount, ServiceZone } from "@/modules/pricing/model";
import { EMPTY_RULE } from "@/modules/pricing/rule-fields";
import { type RuleForm, ruleForm } from "@/modules/pricing/rule-input";
import { AuditLog } from "@/modules/system/model";
import { runSeedSteps } from "../../scripts/lib/seed-steps";
import { setupBusiness } from "./auth";

/** A business with all real starting data (no prices), and its owner. For tests of prices and the catalogue. */
export type TestOwner = BusinessContext & { userId: Types.ObjectId };

const MODELS = [
  Business,
  Settings,
  ServiceCategory,
  Service,
  ServicePricingRule,
  EventType,
  MenuCategory,
  MenuItem,
  MenuTemplate,
  Package,
  CateringConfigVersion,
  Discount,
  ServiceZone,
  AuditLog,
];

export async function setupCatalogue(): Promise<TestOwner> {
  await Promise.all(MODELS.map((m) => m.collection.deleteMany({})));
  const ctx = await setupBusiness();
  await Promise.all(MODELS.map((m) => m.init()));
  await runSeedSteps(ctx);
  return { ...ctx, userId: new Types.ObjectId() };
}

export const revision = async (ctx: BusinessContext) => (await Business.findById(ctx.businessId).lean())!.pricingRevision;
export const lastAudit = (action: string) => AuditLog.findOne({ action }).sort({ _id: -1 }).lean();

export const rule = (over: Partial<RuleForm> = {}): RuleForm => ({ ...ruleForm(EMPTY_RULE), ...over });

export const servicePrice = (serviceId: string, over: Partial<ServicePriceForm> = {}): ServicePriceForm => ({
  id: "",
  serviceId,
  version: 0,
  kind: "main",
  nameEn: "",
  nameBn: "",
  unitEn: "",
  unitBn: "",
  rule: rule(),
  vendorRate: "",
  additional: "",
  additionalLabelEn: "",
  additionalLabelBn: "",
  validFrom: "",
  validTo: "",
  active: true,
  ...over,
});

export const serviceId = async (slug: string) => (await Service.findOne({ slug }).lean())!._id.toHexString();
export const dishId = async (slug: string) => (await MenuItem.findOne({ slug }).lean())!._id.toHexString();

/** The same price and cost in every cell of one type. */
export function fillCells(form: CateringRatesForm, type: CateringType, price: string, cost = ""): CateringRatesForm {
  const cells = form.itemSlabs.flatMap((i) =>
    form.guestSlabs.map((g) => ({ itemSlabKey: i.key, guestSlabKey: g.key, price, cost })),
  );
  return { ...form, cells: { ...form.cells, [type]: cells } };
}
