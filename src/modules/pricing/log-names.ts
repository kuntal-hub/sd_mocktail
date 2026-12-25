import type { Model, Types } from "mongoose";
import type { BusinessContext } from "@/lib/db/scoped";

type Snapshot = Record<string, unknown>;
type Named = { businessId: Types.ObjectId; name?: { en: string }; nameEn?: string };

/** Which field holds ids of which records, and what the change log calls it. */
export type LinkedFields = Record<string, { model: { modelName: string }; as: string }>;

/**
 * Writes the names of linked records in place of their ids: an id would tell the owner nothing in the
 * change log, and the name stays right for that day even when the record is renamed later.
 */
export async function withNames<T extends { before?: Snapshot | null; after: Snapshot }>(
  owner: BusinessContext,
  change: T,
  fields: LinkedFields,
): Promise<{ before: Snapshot | null; after: Snapshot }> {
  const sides = [change.before ?? null, change.after];
  for (const [field, { model, as }] of Object.entries(fields)) {
    const ids = sides.flatMap((s) => s?.[field] ?? []);
    const rows =
      ids.length === 0
        ? []
        : // The collections share only their name; Mongoose cannot type a call on a union of models.
          await (model as Model<Named>).find({ businessId: owner.businessId, _id: { $in: ids } }, { name: 1, nameEn: 1 }).lean();
    const names = new Map(rows.map((r) => [String(r._id), r.name?.en ?? r.nameEn]));
    const nameOf = (id: unknown) => names.get(String(id)) ?? "no longer in the list";
    sides.forEach((side, i) => {
      if (!side || !(field in side)) return;
      const { [field]: value, ...rest } = side;
      sides[i] = { ...rest, [as]: Array.isArray(value) ? value.map(nameOf) : value ? nameOf(value) : null };
    });
  }
  return { before: sides[0] ?? null, after: sides[1]! };
}
