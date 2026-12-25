import type { LocalDate } from "../dates";
import { multiply, type Paise } from "../money";
import { chargeRule, type Charge } from "./rules";
import { findSlab } from "./slabs";
import {
  ANY_ITEMS,
  type CateringConfig,
  type CateringType,
  type CateringTypeConfig,
  type ComponentKey,
  type ComponentMode,
  type LineKind,
  type PriceIssue,
  type PriceLine,
  type PriceRule,
  type PricingConfig,
  type PricingDish,
  type SelectedService,
  type SelectedSlot,
  SERVING_COMPONENTS,
} from "./types";

/*
 * The building blocks shared by the engine and the package calculation, so that a dish, an extra or a
 * service can never be charged in two different ways.
 */

export function makeLine(id: string, kind: LineKind, amountPaise: Paise | null, more: Partial<PriceLine> = {}): PriceLine {
  return { id, kind, name: null, component: null, amountPaise, qty: null, unitPaise: null, minimumApplied: false, ...more };
}

const fromCharge = (id: string, kind: LineKind, c: Charge, more: Partial<PriceLine>): PriceLine =>
  makeLine(id, kind, c.amountPaise, { qty: c.qty, unitPaise: c.unitPaise, minimumApplied: c.minimumApplied, ...more });

/** Collects issues, each only once. */
export class Issues {
  readonly list: PriceIssue[] = [];
  add(code: PriceIssue["code"], ref: string | null = null, limit: number | null = null): void {
    if (!this.list.some((i) => i.code === code && i.ref === ref)) this.list.push({ code, ref, limit });
  }
}

// --- Menu ---

export interface MenuParts {
  itemCount: number;
  /** One entry per slot with a premium dish: the dish whose surcharge applies, null if unknown (D-030). */
  premium: { dish: PricingDish; surchargePaise: Paise | null }[];
  counters: PricingDish[];
}

export function readMenu(config: PricingConfig, menu: readonly SelectedSlot[], issues?: Issues): MenuParts {
  const parts: MenuParts = { itemCount: 0, premium: [], counters: [] };
  for (const slot of menu) {
    const ids = slot.rule === "alternatives" ? slot.dishIds : slot.dishIds.slice(0, 1);
    const dishes = ids.flatMap((id) => {
      const dish = config.dishes[id];
      if (!dish) issues?.add("ITEM_UNAVAILABLE", id);
      return dish ?? [];
    });
    if (dishes.some((d) => d.countsTowardSlab)) parts.itemCount++;
    parts.counters.push(...dishes.filter((d) => d.counterRule));
    const premium = dishes.filter((d) => d.premium && !d.counterRule);
    if (premium.length > 0) {
      const dish =
        premium.find((d) => d.surchargePaise === null) ??
        premium.reduce((a, b) => (b.surchargePaise! > a.surchargePaise! ? b : a));
      parts.premium.push({ dish, surchargePaise: dish.surchargePaise });
    }
  }
  return parts;
}

export const premiumLines = (premium: MenuParts["premium"], guests: number): PriceLine[] =>
  premium.map(({ dish, surchargePaise }) =>
    makeLine(`premium:${dish.id}`, "premium", surchargePaise === null ? null : multiply(surchargePaise, guests), {
      name: dish.name,
      qty: guests,
      unitPaise: surchargePaise,
    }),
  );

export const counterLines = (counters: readonly PricingDish[], guests: number, date: LocalDate): PriceLine[] =>
  counters.map((dish) =>
    fromCharge(`counter:${dish.id}`, "counter", chargeRule(dish.counterRule!, { guests, date }), { name: dish.name }),
  );

// --- Rate table ---

/** Exact item slab, then "any item count", then null: never a neighbouring cell (§9.2). */
export function lookupRate(
  catering: CateringConfig,
  type: CateringType,
  itemCount: number,
  guests: number,
): { ratePaise: Paise | null; anyItems: boolean } {
  const guestSlab = findSlab(catering.guestSlabs, guests);
  const itemSlab = findSlab(catering.itemSlabs, itemCount);
  const cell = (key: string | undefined) =>
    catering.types[type].cells.find((c) => c.itemSlabKey === key && c.guestSlabKey === guestSlab?.key)?.sellingPaise ?? null;
  const exact = itemSlab ? cell(itemSlab.key) : null;
  return exact === null ? { ratePaise: cell(ANY_ITEMS), anyItems: true } : { ratePaise: exact, anyItems: false };
}

// --- Components ---

export const servedSeparately = (type: CateringType, config: CateringTypeConfig): boolean =>
  type === "FOOD_SERVING" && config.servingMode === "separate";

/** What the type does with a component, after the rules no setting can change (§9.3). */
export function componentMode(type: CateringType, config: CateringTypeConfig, key: ComponentKey): ComponentMode | "separate" {
  if (key === "serving_staff") {
    if (type === "SERVING_ONLY") return "included"; // it is what the rate pays for
    if (type === "FOOD_SERVING") return config.servingMode;
  }
  const { mode } = config.components[key];
  return type === "FOOD_ONLY" && mode === "included" && SERVING_COMPONENTS.includes(key) ? "optional" : mode;
}

/** An extra the customer chose. null when it costs nothing extra or is not offered. */
export function componentLine(
  type: CateringType,
  config: CateringTypeConfig,
  key: ComponentKey,
  input: { guests: number; qty?: number; date: LocalDate },
  issues?: Issues,
): PriceLine | null {
  const mode = componentMode(type, config, key);
  if (mode === "not_offered") issues?.add("COMPONENT_NOT_OFFERED", key);
  if (mode !== "optional") return null;
  const charge = chargeRule(config.components[key].rule, input);
  if (charge.issue) issues?.add(charge.issue.code, key, charge.issue.limit);
  return fromCharge(`component:${key}`, "component", charge, { component: key });
}

/** The serving charge of Food + Serving when the owner charges serving separately. */
export function separateServingLine(
  type: CateringType,
  config: CateringTypeConfig,
  guests: number,
  date: LocalDate,
): PriceLine | null {
  if (!servedSeparately(type, config)) return null;
  const charge = chargeRule(config.components.serving_staff.rule, { guests, date });
  return fromCharge("serving", "serving", charge, { component: "serving_staff" });
}

// --- Services and transport ---

/** The chosen price of a service, or its default one, or the first (SRV-04). */
export function serviceLines(
  config: PricingConfig,
  chosen: SelectedService,
  guests: number,
  date: LocalDate,
  issues?: Issues,
): PriceLine[] {
  const service = config.services[chosen.serviceId];
  const id = `service:${chosen.serviceId}`;
  const rule = chosen.ruleId
    ? service?.rules.find((r) => r.id === chosen.ruleId)
    : (service?.rules.find((r) => r.isDefault) ?? service?.rules[0]);
  if (!service || !rule) {
    if (!service || chosen.ruleId) issues?.add("ITEM_UNAVAILABLE", chosen.serviceId);
    return [makeLine(id, "service", null, { name: service?.name ?? null })];
  }
  const charge = chargeRule(rule, { guests, qty: chosen.qty, date });
  if (charge.issue) issues?.add(charge.issue.code, chosen.serviceId, charge.issue.limit);
  const main = fromCharge(`${id}:${rule.id}`, "service", charge, { name: service.name });
  if (charge.amountPaise === null || !rule.additionalPaise) return [main];
  return [main, makeLine(`${id}:${rule.id}:extra`, "service_extra", rule.additionalPaise, { name: rule.additionalLabel ?? null })];
}

/** Transport for the chosen zone; null when the plate rate covers it, or the type does not offer it. */
export function transportLine(
  config: PricingConfig,
  type: CateringType | null,
  zoneId: string | null | undefined,
  guests: number,
  date: LocalDate,
  issues?: Issues,
): PriceLine | null {
  if (!zoneId) return null;
  const zone = config.zones[zoneId];
  if (!zone) issues?.add("ITEM_UNAVAILABLE", zoneId);
  if (type && componentMode(type, config.catering.types[type], "transport") !== "optional") return null;
  const rule: PriceRule = zone?.transportRule ?? { type: "ON_REQUEST", sellingPaise: null };
  const charge = chargeRule(rule, { guests, date });
  if (charge.issue) issues?.add(charge.issue.code, zoneId, charge.issue.limit);
  return fromCharge(`transport:${zoneId}`, "transport", charge, { name: zone?.name ?? null });
}

/** The same thing chosen twice gets two ids, so lists and comparisons never mix them up. */
export function withUniqueIds(lines: PriceLine[]): PriceLine[] {
  const seen = new Map<string, number>();
  return lines.map((line) => {
    const n = (seen.get(line.id) ?? 0) + 1;
    seen.set(line.id, n);
    return n === 1 ? line : { ...line, id: `${line.id}#${n}` };
  });
}
