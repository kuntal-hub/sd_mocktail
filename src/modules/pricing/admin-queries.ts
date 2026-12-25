import { Types } from "mongoose";
import { notFound } from "@/core/errors";
import type { Bp, Paise } from "@/core/money";
import type { RuleType } from "@/core/pricing";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Business, Settings } from "@/modules/business/model";
import { Discount, ServiceZone } from "./model";
import { EMPTY_RULE } from "./rule-fields";
import { percentText, ruleForm, rupeesText } from "./rule-input";
import type { DiscountForm, TaxForm, ZoneForm } from "./schema";

/* For the owner's screens only: these results may hold costs. Never return them to anyone else. */

export interface DiscountRow {
  id: string;
  name: string;
  kind: "percent" | "fixed";
  valueBp: Bp | null;
  valuePaise: Paise | null;
  capPaise: Paise | null;
  minOrderPaise: Paise | null;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
}

export async function listDiscounts(owner: BusinessContext): Promise<DiscountRow[]> {
  await connectDb();
  const rows = await scoped(Discount, owner).find().sort({ active: -1, _id: -1 });
  return rows.map((d) => ({
    id: d._id.toHexString(),
    name: d.name.en,
    kind: d.kind,
    valueBp: d.valueBp,
    valuePaise: d.valuePaise,
    capPaise: d.capPaise,
    minOrderPaise: d.minOrderPaise,
    validFrom: d.validFrom,
    validTo: d.validTo,
    active: d.active,
  }));
}

export async function getDiscountForm(owner: BusinessContext, id: string): Promise<DiscountForm | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDb();
  const d = await scoped(Discount, owner).findById(id);
  if (!d) return null;
  return {
    id,
    version: d.version,
    nameEn: d.name.en,
    nameBn: d.name.bn ?? "",
    kind: d.kind,
    percent: percentText(d.valueBp),
    amount: rupeesText(d.valuePaise),
    cap: rupeesText(d.capPaise),
    minOrder: rupeesText(d.minOrderPaise),
    validFrom: d.validFrom ?? "",
    validTo: d.validTo ?? "",
    eventTypeIds: d.eventTypeIds.map((e) => e.toHexString()),
    active: d.active,
  };
}

export interface ZoneRow {
  id: string;
  name: string;
  places: number;
  /** null = transport is Price on Request */
  transport: { type: RuleType; sellingPaise: Paise | null; perNGuests: number | null; tiers: number } | null;
  showPublicly: boolean;
  active: boolean;
}

export async function listZones(owner: BusinessContext): Promise<ZoneRow[]> {
  await connectDb();
  const rows = await scoped(ServiceZone, owner).find().sort({ order: 1, _id: 1 });
  return rows.map((z) => ({
    id: z._id.toHexString(),
    name: z.name.en,
    places: z.localities.length + z.pinCodes.length,
    transport: z.transportRule && {
      type: z.transportRule.type,
      sellingPaise: z.transportRule.sellingPaise,
      perNGuests: z.transportRule.perNGuests,
      tiers: z.transportRule.tiers.length,
    },
    showPublicly: z.showPublicly,
    active: z.active,
  }));
}

export async function getZoneForm(owner: BusinessContext, id: string): Promise<ZoneForm | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDb();
  const z = await scoped(ServiceZone, owner).findById(id);
  if (!z) return null;
  return {
    id,
    version: z.version,
    nameEn: z.name.en,
    nameBn: z.name.bn ?? "",
    localities: z.localities.map((l) => ({ en: l.en, bn: l.bn ?? "" })),
    pinCodes: z.pinCodes.join(", "),
    transport: ruleForm(z.transportRule ?? EMPTY_RULE),
    showPublicly: z.showPublicly,
    active: z.active,
  };
}

export async function getTaxForm(owner: BusinessContext): Promise<TaxForm> {
  await connectDb();
  const row = await Settings.findOne({ businessId: owner.businessId }).lean();
  if (!row) throw notFound();
  return {
    version: row.version,
    enabled: row.tax?.enabled ?? false,
    rate: row.tax?.rateBp ? percentText(row.tax.rateBp) : "",
    pricesIncludeTax: row.tax?.pricesIncludeTax ?? false,
    labelEn: row.tax?.label?.en ?? "",
    labelBn: row.tax?.label?.bn ?? "",
  };
}

export async function getPricingRevision(owner: BusinessContext): Promise<number> {
  await connectDb();
  const row = await Business.findById(owner.businessId, { pricingRevision: 1 }).lean();
  return row?.pricingRevision ?? 0;
}
