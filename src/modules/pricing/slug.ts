import type { Model, QueryFilter, Types } from "mongoose";
import type { BusinessContext } from "@/lib/db/scoped";

/** The part of a web address made from an English name: "Stage & Lights" → "stage-lights". */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/['’\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return slug || "item";
}

/** A slug no other record of this business has, archived ones included. It never changes afterwards. */
export async function freeSlug<T extends { businessId: Types.ObjectId; slug: string }>(
  model: Model<T>,
  ctx: BusinessContext,
  name: string,
): Promise<string> {
  const base = slugify(name);
  const rows = await model
    .find({ businessId: ctx.businessId, slug: { $regex: `^${base}(-\\d+)?$` } } as QueryFilter<T>, { slug: 1 })
    .lean<{ slug: string }[]>();
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}
