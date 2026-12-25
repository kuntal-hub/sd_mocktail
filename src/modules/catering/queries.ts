import { Types } from "mongoose";
import type { PriceView } from "@/components/ui/price/price-display";
import { CATERING_TYPES, type CateringType, COMPONENT_KEYS, type Slab } from "@/core/pricing";
import { notFound } from "@/core/errors";
import { connectDb } from "@/lib/db/mongoose";
import { publicCache } from "@/lib/db/public-cache";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { countText, ruleForm, rupeesText } from "@/modules/pricing/rule-input";
import { fromPriceView } from "@/modules/pricing/view";
import { CateringConfigVersion, type CateringConfigDoc } from "./model";
import type { CateringRatesForm, CateringTypesForm } from "./schema";

/** The version in force. The seed creates the first one. */
export async function currentCateringConfig(ctx: BusinessContext): Promise<CateringConfigDoc> {
  await connectDb();
  const row = await scoped(CateringConfigVersion, ctx).findOne().sort({ versionNo: -1 });
  if (!row) throw notFound();
  return row;
}

// --- Public ---

export interface PublicCateringType {
  type: CateringType;
  /** The lowest rate per plate that is entered for this type, or ON_REQUEST. */
  fromPerPlate: PriceView;
}

/**
 * The catering types on offer with their "From ₹… per plate" (4.10). Show the amount with
 * `<PriceDisplay price={fromPerPlate} framing="from" />` and the words "per plate".
 */
export async function listPublicCateringTypes(ctx: BusinessContext): Promise<PublicCateringType[]> {
  return cachedTypes(ctx.businessId.toHexString());
}

async function cachedTypes(businessId: string): Promise<PublicCateringType[]> {
  "use cache";
  publicCache("pricing");
  const config = await currentCateringConfig({ businessId: new Types.ObjectId(businessId) });
  return CATERING_TYPES.filter((type) => config.types[type].enabled).map((type) => {
    const rates = config.types[type].cells.flatMap((c) => c.sellingPaise ?? []);
    return { type, fromPerPlate: fromPriceView(rates.length > 0 ? { paise: Math.min(...rates), unit: "PER_PLATE" } : null) };
  });
}

// --- For the owner's screens only: these hold costs ---

export async function getCateringTypesForm(owner: BusinessContext): Promise<CateringTypesForm> {
  const config = await currentCateringConfig(owner);
  const types = CATERING_TYPES.map((type) => {
    const { enabled, servingMode, components } = config.types[type];
    const parts = COMPONENT_KEYS.map((key) => [key, { mode: components[key].mode, rule: ruleForm(components[key].rule) }]);
    return [type, { enabled, servingMode, components: Object.fromEntries(parts) }];
  });
  return { version: config.versionNo, types: Object.fromEntries(types) as CateringTypesForm["types"] };
}

const slabForm = (slabs: Slab[]) => slabs.map((s) => ({ key: s.key, min: String(s.min), max: countText(s.max) }));

function ratesForm(config: CateringConfigDoc): CateringRatesForm {
  const cells = CATERING_TYPES.map((type) => [
    type,
    config.types[type].cells.map((c) => ({
      itemSlabKey: c.itemSlabKey,
      guestSlabKey: c.guestSlabKey,
      price: rupeesText(c.sellingPaise),
      cost: rupeesText(c.costPaise),
    })),
  ]);
  return {
    version: config.versionNo,
    note: "",
    itemSlabs: slabForm(config.itemSlabs),
    guestSlabs: slabForm(config.guestSlabs),
    cells: Object.fromEntries(cells) as CateringRatesForm["cells"],
  };
}

export const getCateringRatesForm = async (owner: BusinessContext): Promise<CateringRatesForm> =>
  ratesForm(await currentCateringConfig(owner));

export interface CateringVersionRow {
  versionNo: number;
  savedAt: Date;
  note: string;
}

export async function listCateringVersions(owner: BusinessContext): Promise<CateringVersionRow[]> {
  await connectDb();
  const rows = await CateringConfigVersion.find(scoped(CateringConfigVersion, owner).filter(), { versionNo: 1, effectiveFrom: 1, note: 1 })
    .sort({ versionNo: -1 })
    .limit(200)
    .lean();
  return rows.map((r) => ({ versionNo: r.versionNo, savedAt: r.effectiveFrom, note: r.note }));
}

/** An old version exactly as it was saved (RATE-08). */
export async function getCateringVersion(
  owner: BusinessContext,
  versionNo: number,
): Promise<(CateringVersionRow & { rates: CateringRatesForm }) | null> {
  await connectDb();
  const row = await scoped(CateringConfigVersion, owner).findOne({ versionNo });
  return row ? { versionNo, savedAt: row.effectiveFrom, note: row.note, rates: ratesForm(row) } : null;
}
