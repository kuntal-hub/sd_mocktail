import { parseRupees } from "@/core/money";
import { ANY_ITEMS, CATERING_TYPES, type CateringConfig, type CateringType, checkSlabs, type PricingConfig, type PricingDish } from "@/core/pricing";
import type { CateringRatesForm } from "./schema";

/** "7–10 items", "800+ guests" from typed text. */
export function rangeName({ min, max }: { min: string; max: string }, unit: string): string {
  const range = max === "" ? `${min || "…"}+` : min === max ? min : `${min || "…"}–${max}`;
  return `${range} ${unit}`;
}

/** Serving does not depend on the menu, so its row for "any number" stands first. */
export function itemLines(type: CateringType, { itemSlabs }: Pick<CateringRatesForm, "itemSlabs">) {
  const any = { key: ANY_ITEMS, label: "Any number", name: "any number of items" };
  const ranges = itemSlabs.map((s) => ({ key: s.key, label: rangeName(s, "items"), name: rangeName(s, "items") }));
  return type === "SERVING_ONLY" ? [any, ...ranges] : [...ranges, any];
}

const TRY_DISH = "try";
const tryDish: PricingDish = { id: TRY_DISH, name: { en: "Item", bn: "Item" }, premium: false, surchargePaise: null, countsTowardSlab: true, counterRule: null };

/**
 * The present configuration with the rates that are being typed, for the calculator beside the table.
 * null while the ranges do not fit together. A rate that cannot be read counts as missing.
 */
export function withDraftRates(config: PricingConfig, draft: Pick<CateringRatesForm, "itemSlabs" | "guestSlabs" | "cells">): PricingConfig | null {
  const slabs = (rows: CateringRatesForm["itemSlabs"]) =>
    rows.map((r) => ({ key: r.key, min: Number(r.min || NaN), max: r.max.trim() === "" ? null : Number(r.max) }));
  const [itemSlabs, guestSlabs] = [slabs(draft.itemSlabs), slabs(draft.guestSlabs)];
  if (checkSlabs(itemSlabs).length > 0 || checkSlabs(guestSlabs).length > 0) return null;
  const types = CATERING_TYPES.map((type): [CateringType, CateringConfig["types"][CateringType]] => [
    type,
    {
      ...config.catering.types[type],
      enabled: true, // a type can be tried out before it is offered
      cells: draft.cells[type].map((c) => ({
        itemSlabKey: c.itemSlabKey,
        guestSlabKey: c.guestSlabKey,
        sellingPaise: c.price === "" ? null : parseRupees(c.price),
      })),
    },
  ]);
  return {
    ...config,
    dishes: { [TRY_DISH]: tryDish },
    catering: { itemSlabs, guestSlabs, types: Object.fromEntries(types) as CateringConfig["types"] },
  };
}

/** A menu of this many ordinary items. */
export const tryMenu = (items: number) =>
  Array.from({ length: Math.min(items, 200) }, (_, i) => ({ key: `item${i}`, rule: "single" as const, dishIds: [TRY_DISH] }));
