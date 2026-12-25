import {
  CATERING_TYPES,
  type CateringType,
  COMPONENT_KEYS,
  type ComponentKey,
  type ComponentMode,
  SERVING_COMPONENTS,
  type Slab,
} from "@/core/pricing";
import { EMPTY_RULE } from "@/modules/pricing/rule-fields";
import type { StoredTypeConfig } from "./model";

/**
 * The starting ranges of §9.2 and what each catering type covers (§9.3). Every rate is empty: prices
 * are the owner's, and until they are entered customers read "Price on Request".
 */
const ranges = (prefix: string, starts: number[]): Slab[] =>
  starts.map((min, i) => ({ key: `${prefix}${i + 1}`, min, max: (starts[i + 1] ?? 0) - 1 > 0 ? starts[i + 1]! - 1 : null }));

export const SEED_ITEM_SLABS = ranges("i", [1, 7, 11, 15, 19]);
export const SEED_GUEST_SLABS = ranges("g", [1, 100, 200, 500, 800]);

function startingMode(type: CateringType, key: ComponentKey): ComponentMode {
  if (type === "SERVING_ONLY" && key === "additional_counters") return "not_offered"; // counters serve food
  if (key === "table_service") return "optional";
  if (type === "COMPLETE") return "included";
  if (type === "FOOD_ONLY") return "optional";
  return SERVING_COMPONENTS.includes(key) ? "included" : "optional";
}

export const seedTypes = () =>
  Object.fromEntries(
    CATERING_TYPES.map((type): [CateringType, StoredTypeConfig] => [
      type,
      {
        enabled: true,
        servingMode: "included", // A-1
        cells: [],
        components: Object.fromEntries(
          COMPONENT_KEYS.map((key) => [key, { mode: startingMode(type, key), rule: EMPTY_RULE }]),
        ) as StoredTypeConfig["components"],
      },
    ]),
  ) as Record<CateringType, StoredTypeConfig>;
