import { cacheLife, cacheTag } from "next/cache";

/** Tags of publicly cached data (ARCHITECTURE §7). Owner actions refresh them with `updateTag`. */
export type PublicTag =
  | "business"
  | "site"
  | "catalog"
  | "menus"
  | "packages"
  | "themes"
  | "gallery"
  | "reviews"
  | "zones"
  | "vendors"
  | "pricing";

/**
 * First line of a `"use cache"` function that reads public data (D-060). Outside Next.js (tests and
 * scripts) there is no cache, and the function simply runs. Pass only plain values to such a function:
 * a BusinessContext holds an ObjectId, so hand over `ctx.businessId.toHexString()` instead.
 */
export function publicCache(...tags: PublicTag[]): void {
  if (!process.env.NEXT_RUNTIME) return;
  cacheLife("days");
  cacheTag(...tags);
}
