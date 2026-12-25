import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { EventType, Service, ServiceCategory } from "./model";
import { SEED_ADD_ONS, SEED_CATEGORIES, SEED_EVENT_TYPES } from "./seed-data";

/**
 * Adds the starting categories, event types and add-on services that are not there yet. A row that
 * exists is left exactly as it is, also when the owner renamed, hid or archived it.
 */
export async function seedCatalog(ctx: BusinessContext): Promise<number> {
  const { businessId } = ctx;
  // On an empty database the unique indexes come first: they make a second run safe.
  await Promise.all([ServiceCategory.init(), EventType.init(), Service.init()]);
  return withTransaction(async () => {
    const categories = await ServiceCategory.bulkWrite(
      SEED_CATEGORIES.map((c, order) => ({
        updateOne: {
          filter: { businessId, slug: c.slug },
          update: {
            $setOnInsert: { name: { en: c.en, bn: c.bn }, summary: c.summary, illustrationKey: c.slug, order, active: true },
          },
          upsert: true,
        },
      })),
    );
    const eventTypes = await EventType.bulkWrite(
      SEED_EVENT_TYPES.map((e, order) => ({
        updateOne: {
          filter: { businessId, slug: e.slug },
          update: { $setOnInsert: { name: { en: e.en, bn: e.bn }, illustrationKey: e.slug, order, active: true } },
          upsert: true,
        },
      })),
    );
    const rows = await ServiceCategory.find({ businessId, slug: { $in: SEED_ADD_ONS.map((a) => a.category) } }).lean();
    const idOf = new Map(rows.map((r) => [r.slug, r._id]));
    const services = await Service.bulkWrite(
      SEED_ADD_ONS.map((a, order) => ({
        updateOne: {
          filter: { businessId, slug: a.slug },
          update: {
            $setOnInsert: {
              categoryId: idOf.get(a.category)!,
              name: { en: a.en, bn: a.bn },
              isAddOn: true,
              addOnKind: a.kind,
              status: "active" as const,
              order,
            },
          },
          upsert: true,
        },
      })),
    );
    return categories.upsertedCount + eventTypes.upsertedCount + services.upsertedCount;
  });
}
