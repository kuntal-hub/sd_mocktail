import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { Business } from "./model";
import { DEFAULT_BUSINESS } from "./constants";

let cachedContext: BusinessContext | null = null;

/**
 * The business for this request. Today there is one, created by `pnpm seed`. When more businesses
 * are added later, this resolves the business from the host name instead (ARCHITECTURE §13).
 */
export async function getBusinessContext(): Promise<BusinessContext> {
  if (cachedContext) return cachedContext;
  await connectDb();
  const business = await Business.findOne({ slug: DEFAULT_BUSINESS.slug }, { _id: 1 }).lean();
  if (!business) {
    throw new Error("No business record found. Run `pnpm seed` once to create it (docs/SETUP.md).");
  }
  cachedContext = { businessId: business._id };
  return cachedContext;
}

/** Tests only. */
export function resetBusinessContextCache(): void {
  cachedContext = null;
}
