import type { Types } from "mongoose";
import { withTransaction } from "@/lib/db/transaction";
import { DEFAULT_BUSINESS } from "./constants";
import { Business, Settings } from "./model";

/**
 * The single business (FUT-01). The seed creates it with its settings in one transaction.
 * The record is real starting data, not demo data (D-024), so the seed may run in production.
 */
export interface EnsureBusinessResult {
  businessId: Types.ObjectId;
  created: boolean;
}

/** Creates the business and its settings if they do not exist yet. Safe to run more than once. */
export async function ensureBusiness(): Promise<EnsureBusinessResult> {
  return withTransaction(async () => {
    const existing = await Business.findOne({ slug: DEFAULT_BUSINESS.slug }).lean();
    if (existing) {
      const hasSettings = await Settings.exists({ businessId: existing._id });
      if (!hasSettings) await Settings.create([{ businessId: existing._id }]);
      return { businessId: existing._id, created: false };
    }
    const [business] = await Business.create([
      { slug: DEFAULT_BUSINESS.slug, name: { ...DEFAULT_BUSINESS.name } },
    ]);
    if (!business) throw new Error("business was not created");
    await Settings.create([{ businessId: business._id }]);
    return { businessId: business._id, created: true };
  });
}
