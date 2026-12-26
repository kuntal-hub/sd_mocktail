import type { PackageForPricing } from "@/core/pricing";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { packageToPrice } from "@/modules/packages/base";
import { copyOf } from "@/modules/packages/copy";
import { Package, type PackageDoc } from "@/modules/packages/model";
import type { QuoteInput } from "./schema";

/** Owner only: a quotation that starts from a package (QT-01, §9.6). */
export interface QuotedPackage {
  name: Text2;
  price: PackageForPricing;
}

const toPrice = async (owner: BusinessContext, row: PackageDoc): Promise<PackageForPricing> => {
  const pkg = packageToPrice(await copyOf(owner, row._id.toHexString(), row));
  // "Cannot be taken out" is a limit for customers. The owner may, and then the price goes down with it.
  return { ...pkg, base: { ...pkg.base, services: pkg.base.services.map((s) => ({ ...s, required: false })) } };
};

/** The package as it is today, also when it is no longer on the website. */
export async function findQuotedPackage(owner: BusinessContext, id: string): Promise<QuotedPackage | null> {
  const row = await scoped(Package, owner, { includeArchived: true }).findById(id);
  return row && { name: text2(row.name), price: await toPrice(owner, row) };
}

/** What is in a package, as the choices of a quotation. */
export type PackageSet = Pick<QuoteInput, "cateringType" | "menu" | "components" | "services">;
export const packageSet = ({ base }: PackageForPricing): PackageSet => ({
  cateringType: base.catering.type,
  menu: base.catering.menu.flatMap(({ key, rule, dishIds }) => (dishIds.length > 0 ? [{ key, rule, dishIds: [...dishIds] }] : [])),
  components: (base.catering.components ?? []).map(({ key, qty }) => ({ key, qty: qty ?? null })),
  services: base.services.map(({ serviceId, ruleId, qty }) => ({ serviceId, ruleId: ruleId ?? "", qty: qty ?? null })),
});

export interface PackageChoice {
  id: string;
  name: string;
  pricePaise: number | null;
  minGuests: number | null;
  maxGuests: number | null;
  set: PackageSet;
}

/** The packages on the website, and `keep`, the one a draft already uses. */
export async function listPackageChoices(owner: BusinessContext, keep = ""): Promise<PackageChoice[]> {
  const rows = await scoped(Package, owner, { includeArchived: true })
    .find({ $or: [{ status: "active" }, ...(keep ? [{ _id: keep }] : [])] })
    .sort({ featured: -1, "name.en": 1 });
  return Promise.all(
    rows.map(async (row) => ({
      id: row._id.toHexString(),
      name: row.name.en,
      pricePaise: row.basePricePaise,
      minGuests: row.guestCapacity.min,
      maxGuests: row.guestCapacity.max,
      set: packageSet(await toPrice(owner, row)),
    })),
  );
}

/** Names for the list on `/admin/quotations/new`. */
export async function listPackageNames(owner: BusinessContext): Promise<{ id: string; name: string }[]> {
  const rows = await scoped(Package, owner).find({ status: "active" }).sort({ featured: -1, "name.en": 1 });
  return rows.map((row) => ({ id: row._id.toHexString(), name: row.name.en }));
}
