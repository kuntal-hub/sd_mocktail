import { fromRupees } from "../money";
import {
  ANY_ITEMS,
  CATERING_TYPES,
  COMPONENT_KEYS,
  type CateringSelection,
  type CateringType,
  type CateringTypeConfig,
  type ComponentKey,
  type PriceRule,
  type PricingConfig,
  type PricingDish,
  type RateCell,
  type SelectedSlot,
} from "./types";

/**
 * TEST ONLY: the invented figures of requirements §9.7. Never import this outside *.test.ts files and
 * never seed it (HON-04); tests/design/pricing-rules.test.ts checks that.
 */
export const rs = fromRupees;
const name = (en: string) => ({ en, bn: en });
const rule = (type: PriceRule["type"], rupees: number | null, more: Partial<PriceRule> = {}): PriceRule => ({
  type,
  sellingPaise: rupees === null ? null : rs(rupees),
  ...more,
});

const itemSlabs = [
  { key: "i1", min: 1, max: 6 },
  { key: "i2", min: 7, max: 10 },
  { key: "i3", min: 11, max: 14 },
  { key: "i4", min: 15, max: 18 },
  { key: "i5", min: 19, max: null },
];
const guestSlabs = [
  { key: "g1", min: 1, max: 199 },
  { key: "g2", min: 200, max: 499 },
  { key: "g3", min: 500, max: null },
];
const FOOD_RATES = [300, 400, 500, 600, 700];
const GUEST_CHANGE = [0, -20, -40];
const TYPE_ADDS: Record<Exclude<CateringType, "SERVING_ONLY">, number> = { FOOD_ONLY: 0, FOOD_SERVING: 80, COMPLETE: 150 };

const cells = (type: CateringType): RateCell[] =>
  type === "SERVING_ONLY"
    ? guestSlabs.map((g, i) => ({ itemSlabKey: ANY_ITEMS, guestSlabKey: g.key, sellingPaise: rs([90, 80, 70][i]!) }))
    : itemSlabs.flatMap((s, i) =>
        guestSlabs.map((g, j) => ({
          itemSlabKey: s.key,
          guestSlabKey: g.key,
          sellingPaise: rs(FOOD_RATES[i]! + GUEST_CHANGE[j]! + TYPE_ADDS[type]),
        })),
      );

const COMPONENT_RULES: Partial<Record<ComponentKey, PriceRule>> = {
  serving_staff: rule("PER_N_GUESTS", 800, { perNGuests: 25 }),
  buffet_setup: rule("FIXED", 5000),
  utensils_crockery: rule("PER_PLATE", 15),
};

const typeConfig = (type: CateringType): CateringTypeConfig => ({
  enabled: true,
  servingMode: "included",
  cells: cells(type),
  components: Object.fromEntries(
    COMPONENT_KEYS.map((key) => [
      key,
      { mode: type === "COMPLETE" ? "included" : "optional", rule: COMPONENT_RULES[key] ?? rule("ON_REQUEST", null) },
    ]),
  ) as CateringTypeConfig["components"],
});

const dish = (id: string, more: Partial<PricingDish> = {}): PricingDish => ({
  id,
  name: name(id),
  premium: false,
  surchargePaise: null,
  countsTowardSlab: true,
  counterRule: null,
  ...more,
});

/** A fresh copy every time, so no test can disturb another. */
export function testConfig(): PricingConfig {
  const plain = Array.from({ length: 40 }, (_, i) => dish(`d${i + 1}`));
  const special = [
    dish("premium60", { premium: true, surchargePaise: rs(60) }),
    dish("premium40", { premium: true, surchargePaise: rs(40) }),
    dish("premium0", { premium: true, surchargePaise: 0 }),
    dish("premiumUnpriced", { premium: true }),
    dish("water", { countsTowardSlab: false }),
    dish("fuchka", { countsTowardSlab: false, counterRule: rule("FIXED", 6000) }),
    dish("counterUnpriced", { countsTowardSlab: false, counterRule: rule("FIXED", null) }),
  ];
  return {
    version: "C1.P1",
    catering: {
      itemSlabs: itemSlabs.map((s) => ({ ...s })),
      guestSlabs: guestSlabs.map((s) => ({ ...s })),
      types: Object.fromEntries(CATERING_TYPES.map((t) => [t, typeConfig(t)])) as PricingConfig["catering"]["types"],
    },
    dishes: Object.fromEntries([...plain, ...special].map((d) => [d.id, d])),
    services: {
      photo: {
        id: "photo",
        name: name("Photography"),
        rules: [
          { id: "day", name: name("Full day"), isDefault: true, ...rule("PER_DAY", 12000, { minQty: 1, maxQty: 3 }) },
          { id: "hour", name: name("By the hour"), isDefault: false, ...rule("PER_HOUR", 1500, { minChargePaise: rs(5000) }) },
        ],
      },
      gifts: {
        id: "gifts",
        name: name("Return gifts"),
        rules: [
          {
            id: "each",
            name: name("Gift"),
            isDefault: true,
            ...rule("PER_PERSON", 50, { additionalPaise: rs(500) }),
            additionalLabel: name("Delivery"),
          },
        ],
      },
      mandap: { id: "mandap", name: name("Mandap"), rules: [{ id: "one", name: name("Mandap"), isDefault: true, ...rule("FIXED", 25000) }] },
      unpriced: { id: "unpriced", name: name("Lighting"), rules: [] },
    },
    zones: {
      A: { id: "A", name: name("Zone A"), transportRule: rule("FIXED", 2000) },
      B: { id: "B", name: name("Zone B"), transportRule: null },
    },
    discounts: [],
    tax: { enabled: false, rateBp: 0, pricesIncludeTax: false, label: name("GST") },
  };
}

/** `count` ordinary dishes, then the named ones, one slot each. */
export const menuOf = (count: number, ...extra: string[]): SelectedSlot[] =>
  [...Array.from({ length: count }, (_, i) => `d${i + 1}`), ...extra].map((id, i) => ({ key: `s${i}`, rule: "single", dishIds: [id] }));

export const meal = (
  type: CateringType,
  items: number | SelectedSlot[],
  guests: number,
  ...components: ComponentKey[]
): CateringSelection => ({
  type,
  guests,
  menu: typeof items === "number" ? menuOf(items) : items,
  components: components.map((key) => ({ key })),
});
