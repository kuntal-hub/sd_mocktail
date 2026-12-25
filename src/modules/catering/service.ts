import { diffChanges, type FieldChange } from "@/core/audit";
import { conflict } from "@/core/errors";
import { ANY_ITEMS, CATERING_TYPES, type Slab, slabLabel } from "@/core/pricing";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { type OwnerContext, recordPricingChange } from "@/modules/pricing/service";
import { CateringConfigVersion, type CateringConfigDoc, type StoredCell } from "./model";
import { COMPONENT_NAMES, TYPE_NAMES } from "./names";
import type { CateringRatesInput, CateringTypesInput } from "./schema";
import { SEED_GUEST_SLABS, SEED_ITEM_SLABS, seedTypes } from "./seed-data";

type Parts = Pick<CateringConfigDoc, "itemSlabs" | "guestSlabs" | "types">;

/** Version 1: the usual ranges and types, without a single price. Nothing happens when a version exists. */
export async function seedCatering(ctx: BusinessContext): Promise<number> {
  await CateringConfigVersion.init();
  const { businessId } = ctx;
  if (await CateringConfigVersion.exists({ businessId })) return 0;
  await CateringConfigVersion.create([
    {
      businessId,
      versionNo: 1,
      effectiveFrom: new Date(),
      note: "Starting ranges, no rates yet",
      itemSlabs: SEED_ITEM_SLABS,
      guestSlabs: SEED_GUEST_SLABS,
      types: seedTypes(),
    },
  ]);
  return 1;
}

/**
 * Saves a change as a new version; the old one stays as it was, so an old quotation can still be
 * explained (RATE-08). Refused when someone saved a newer version since the form was opened (IMP-15).
 */
async function publish(
  owner: OwnerContext,
  openedVersion: number,
  note: string,
  action: string,
  change: (now: CateringConfigDoc) => { next: Parts; changes: FieldChange[] },
): Promise<number> {
  try {
    return await withTransaction(async () => {
      const now = await CateringConfigVersion.findOne({ businessId: owner.businessId }).sort({ versionNo: -1 }).lean<CateringConfigDoc>();
      if (!now || now.versionNo !== openedVersion) throw conflict();
      const { next, changes } = change(now);
      const versionNo = now.versionNo + 1;
      await CateringConfigVersion.create([
        { ...next, versionNo, effectiveFrom: new Date(), note, businessId: owner.businessId, createdBy: owner.userId },
      ]);
      await recordPricingChange(owner, {
        action,
        entity: "cateringConfig",
        entityId: String(versionNo),
        changes: shortened(changes),
      });
      return versionNo;
    });
  } catch (error) {
    // Two saves at the same moment: the unique version number lets only one of them through.
    if ((error as { code?: unknown }).code === 11000) throw conflict();
    throw error;
  }
}

export const saveCateringTypes = (owner: OwnerContext, input: CateringTypesInput): Promise<number> =>
  publish(owner, input.version, "", "catering_types.changed", (now) => {
    const changes: FieldChange[] = [];
    const note = (field: string, from: unknown, to: unknown) => {
      if (diffChanges({ value: from }, { value: to }).length > 0) changes.push({ field, from, to });
    };
    const types = { ...now.types };
    for (const type of CATERING_TYPES) {
      const [old, set] = [now.types[type], input.types[type]];
      types[type] = { ...old, enabled: set.enabled, servingMode: set.servingMode, components: set.components };
      note(`${TYPE_NAMES[type]} offered`, old.enabled, set.enabled);
      note(`${TYPE_NAMES[type]} serving`, old.servingMode, set.servingMode);
      for (const [key, name] of Object.entries(COMPONENT_NAMES)) {
        const [a, b] = [old.components[key as keyof typeof COMPONENT_NAMES], set.components[key as keyof typeof COMPONENT_NAMES]];
        const field = `${TYPE_NAMES[type]} ${name.toLowerCase()}`;
        note(field, a.mode.replace("_", " "), b.mode.replace("_", " "));
        note(`${field} price rule`, plainRule(a.rule), plainRule(b.rule));
      }
    }
    return { next: { itemSlabs: now.itemSlabs, guestSlabs: now.guestSlabs, types }, changes };
  });

/** Without the empty fields, so that the change log reads "type FIXED, selling ₹5,000". */
const plainRule = (rule: object) => Object.fromEntries(Object.entries(rule).filter(([, v]) => v !== null && !(Array.isArray(v) && v.length === 0)));

export const saveCateringRates = (owner: OwnerContext, input: CateringRatesInput): Promise<number> =>
  publish(owner, input.version, input.note, "catering_rates.changed", (now) => {
    const next = { itemSlabs: input.itemSlabs, guestSlabs: input.guestSlabs, types: { ...now.types } };
    const changes: FieldChange[] = [];
    const ranges = (slabs: Slab[]) => slabs.map(slabLabel);
    if (ranges(now.itemSlabs).join() !== ranges(next.itemSlabs).join()) {
      changes.push({ field: "Ranges of food items", from: ranges(now.itemSlabs), to: ranges(next.itemSlabs) });
    }
    if (ranges(now.guestSlabs).join() !== ranges(next.guestSlabs).join()) {
      changes.push({ field: "Ranges of guests", from: ranges(now.guestSlabs), to: ranges(next.guestSlabs) });
    }
    for (const type of CATERING_TYPES) {
      const cells = input.cells[type]
        .filter((c) => c.price !== null || c.cost !== null)
        .map((c): StoredCell => ({ itemSlabKey: c.itemSlabKey, guestSlabKey: c.guestSlabKey, sellingPaise: c.price, costPaise: c.cost }));
      const [before, after] = [cellTexts(now.types[type].cells, now), cellTexts(cells, next)];
      for (const field of new Set([...before.keys(), ...after.keys()])) {
        const [from, to] = [before.get(field) ?? null, after.get(field) ?? null];
        if (from !== to) changes.push({ field: `${TYPE_NAMES[type]} ${field}`, from, to });
      }
      next.types[type] = { ...now.types[type], cells };
    }
    return { next, changes };
  });

/** "7–10 items, 100–199 guests: pricePaise" → the amount. The ending makes the change log show rupees. */
function cellTexts(cells: StoredCell[], { itemSlabs, guestSlabs }: Pick<Parts, "itemSlabs" | "guestSlabs">): Map<string, number> {
  const label = (slabs: Slab[], key: string) => {
    const slab = slabs.find((s) => s.key === key);
    return slab ? slabLabel(slab) : key;
  };
  return new Map(
    cells.flatMap((c) => {
      const items = c.itemSlabKey === ANY_ITEMS ? "any number of items" : `${label(itemSlabs, c.itemSlabKey)} items`;
      const place = `${items}, ${label(guestSlabs, c.guestSlabKey)} guests`;
      return [
        ...(c.sellingPaise === null ? [] : [[`${place}: pricePaise`, c.sellingPaise] as const]),
        ...(c.costPaise === null ? [] : [[`${place}: costPaise`, c.costPaise] as const]),
      ];
    }),
  );
}

const MAX_LOGGED = 60;
/** The versions keep every value, so a very long list may be cut in the change log. */
const shortened = (changes: FieldChange[]): FieldChange[] =>
  changes.length <= MAX_LOGGED
    ? changes
    : [...changes.slice(0, MAX_LOGGED), { field: "More changes", from: null, to: `${changes.length - MAX_LOGGED}, see the version history` }];
