import { toLocalDate } from "@/core/dates";
import type { Paise } from "@/core/money";
import { CATERING_TYPES, type CateringType, price, type PriceResult, type PricingConfig, slabLabel } from "@/core/pricing";

/*
 * What the thali on the landing page costs (LP-04), worked out by the engine in the browser. The page
 * fetches this file when the thali is first used, so the engine is no part of its first load.
 */

/** Complete catering if it is offered, else the first type that is. Always shown and easy to change. */
export const usualType = (config: PricingConfig): CateringType =>
  config.catering.types.COMPLETE.enabled ? "COMPLETE" : (CATERING_TYPES.find((type) => config.catering.types[type].enabled) ?? "COMPLETE");

/** The public prices the thali needs, and no more, so the page stays small. */
export function plateConfig(config: PricingConfig, dishIds: readonly string[]): PricingConfig {
  const used = usualType(config);
  const { types } = config.catering;
  const slim = (type: CateringType) => (type === used ? types[type] : { ...types[type], enabled: false, cells: [] });
  return {
    ...config,
    catering: {
      ...config.catering,
      types: { FOOD_ONLY: slim("FOOD_ONLY"), SERVING_ONLY: slim("SERVING_ONLY"), FOOD_SERVING: slim("FOOD_SERVING"), COMPLETE: slim("COMPLETE") },
    },
    dishes: Object.fromEntries(dishIds.flatMap((id) => (config.dishes[id] ? [[id, config.dishes[id]]] : []))),
    services: {},
    zones: {},
  };
}

export interface PlatePrice extends Pick<PriceResult, "status" | "totalPaise"> {
  /** The menu size the rate is for, such as "7–10" */
  size: string | null;
  perPlatePaise: Paise | null;
}

export const pricePlate = (config: PricingConfig, dishIds: readonly string[], guests: number): PlatePrice => {
  const menu = dishIds.map((id) => ({ key: id, rule: "single" as const, dishIds: [id] }));
  const { status, totalPaise, catering } = price(config, { guests, today: toLocalDate(), catering: { type: usualType(config), guests, menu } });
  return { status, totalPaise, size: catering?.itemSlab ? slabLabel(catering.itemSlab) : null, perPlatePaise: catering?.perPlatePaise ?? null };
};
