import { multiply, type Paise, sum } from "../money";
import { eventDay, onRequest, priceCatering } from "./engine";
import {
  componentLine,
  counterLines,
  Issues,
  lookupRate,
  makeLine,
  premiumLines,
  readMenu,
  separateServingLine,
  serviceLines,
  transportLine,
} from "./parts";
import { isCount } from "./rules";
import { finish } from "./totals";
import type {
  CateringSelection,
  CateringType,
  ComponentKey,
  LineKind,
  OwnerAdjustments,
  PackageForPricing,
  PriceLine,
  PriceResult,
  PricingConfig,
  PricingSelection,
  SelectedService,
} from "./types";

/**
 * Package prices by difference (§9.6, IMP-01):
 *
 *   final = base price + [customised set at engine prices − base set at engine prices] + additions …
 *
 * One thing changes at a time: menu, premium dishes, catering type, guests, then services. Each step's
 * difference is its line, so the lines always add up. What stays the same is never looked up, which is
 * why an unchanged package costs exactly its base price even while rates are missing.
 */
export function pricePackage(
  config: PricingConfig,
  pkg: PackageForPricing,
  selection: PricingSelection,
  owner: OwnerAdjustments = {},
): PriceResult {
  const issues = new Issues();
  const from = pkg.base.catering;
  const to = selection.catering ?? from;
  if (!isCount(selection.guests) || !isCount(to.guests)) {
    issues.add("INVALID_GUESTS");
    return onRequest(config, issues);
  }
  const date = eventDay(selection);
  const meal = priceCatering(config, to, date, Boolean(selection.zoneId), issues);
  const steps = new Steps();

  // 1 and 3 and 4: the plate rate.
  const [items0, items1] = [readMenu(config, from.menu), readMenu(config, to.menu)];
  const plates = (type: CateringType, items: number, guests: number): Paise | null => {
    if (!config.catering.types[type].enabled) return null;
    const { ratePaise } = lookupRate(config.catering, type, items, guests);
    return ratePaise === null ? null : multiply(Math.max(0, ratePaise + pkg.perPlateOffsetPaise), guests);
  };
  const sameRate = from.type === to.type && from.guests === to.guests && items0.itemCount === items1.itemCount;
  const rateKnown =
    sameRate ||
    steps.spread(
      [
        plates(from.type, items0.itemCount, from.guests),
        plates(from.type, items1.itemCount, from.guests),
        plates(to.type, items1.itemCount, from.guests),
        plates(to.type, items1.itemCount, to.guests),
      ],
      ["package_menu", "package_type", "package_guests"],
    );

  if (!rateKnown) {
    // The plate rate of what they chose is missing: said by a line, so nobody takes the rest for the whole price.
    const changed = items0.itemCount !== items1.itemCount ? "package_menu" : from.type !== to.type ? "package_type" : "package_guests";
    steps.unknown.push(makeLine(changed, changed, null));
  }

  // 2: premium dishes, then what the new type and guest count make of them.
  const premium = (menu: typeof items0, type: CateringType, guests: number) =>
    type === "SERVING_ONLY" ? [] : premiumLines(menu.premium, guests);
  const premium0 = premium(items0, from.type, from.guests);
  const premium3 = premium(items1, to.type, to.guests);
  steps.spread(
    [premium0, premium(items1, from.type, from.guests), premium(items1, to.type, from.guests), premium3].map(known),
    ["package_premium", "package_type", "package_guests"],
  );
  steps.unknown.push(...unmatched(premium0, premium3));

  // Serving that Food + Serving charges separately belongs to the type and the guests.
  const serving = (type: CateringType, guests: number) =>
    separateServingLine(type, config.catering.types[type], guests, date) ?? free;
  const servingLines = [serving(from.type, from.guests), serving(to.type, from.guests), serving(to.type, to.guests)];
  steps.item(servingLines, ["package_type", "package_guests"]);

  // Counters: which ones, and what the type and guest count make of the ones that were there.
  const counters = (menu: typeof items0, type: CateringType, guests: number) =>
    type === "SERVING_ONLY" ? [] : counterLines(menu.counters, guests, date);
  const counters1 = counters(items1, to.type, to.guests);
  for (const dish of items0.counters) {
    const one = { ...items0, counters: [dish] };
    const path = [[from.type, from.guests], [to.type, from.guests], [to.type, to.guests]] as const;
    const before = path.map(([type, guests]) => counters(one, type, guests)[0] ?? free);
    const kept = counters1.findIndex((l) => l.id === `counter:${dish.id}`);
    if (kept >= 0) counters1.splice(kept, 1);
    const stays = kept >= 0 || (to.type === "SERVING_ONLY" && items1.counters.includes(dish));
    steps.item([...before, stays ? before[2]! : free], ["package_type", "package_guests", "package_removed"]);
  }
  steps.last.push(...counters1);

  // Optional extras.
  const extras = (c: CateringSelection) => new Map((c.components ?? []).map((x) => [x.key, x.qty]));
  const [extras0, extras1] = [extras(from), extras(to)];
  const extra = (type: CateringType, key: ComponentKey, qty: number | undefined, guests: number) =>
    componentLine(type, config.catering.types[type], key, { guests, qty, date }) ?? free;
  for (const [key, qty] of extras0) {
    const before = [extra(from.type, key, qty, from.guests), extra(to.type, key, qty, from.guests), extra(to.type, key, qty, to.guests)];
    const kept = extras1.has(key);
    const now = kept ? extra(to.type, key, extras1.get(key), to.guests) : free;
    steps.item([...before, now], ["package_type", "package_guests", kept ? "package_quantity" : "package_removed"]);
  }
  for (const [key, qty] of extras1) {
    if (extras0.has(key) || (key === "transport" && selection.zoneId)) continue;
    steps.item([free, extra(to.type, key, qty, to.guests)], ["package_added"]);
  }

  // 5: services.
  const chosen = [...(selection.services ?? [])];
  const service = (s: SelectedService, guests: number, report?: Issues): PriceLine => oneLine(serviceLines(config, s, guests, date, report));
  for (const base of pkg.base.services) {
    const same = chosen.findIndex((s) => s.serviceId === base.serviceId && s.ruleId === base.ruleId);
    const index = same >= 0 ? same : chosen.findIndex((s) => s.serviceId === base.serviceId);
    let now: SelectedService | null = index >= 0 ? chosen.splice(index, 1)[0]! : null;
    if (!now && base.required) {
      issues.add("REQUIRED_SERVICE", base.serviceId);
      now = base;
    }
    steps.item(
      [service(base, from.guests), service(base, selection.guests), now ? service(now, selection.guests, issues) : free],
      ["package_guests", now ? "package_quantity" : "package_removed"],
    );
  }
  const added = chosen.map((s) => ({ ...service(s, selection.guests, issues), kind: "package_added" as const }));

  const transportInside = extras0.has("transport");
  const transport = transportInside ? null : transportLine(config, to.type, selection.zoneId, selection.guests, date, issues);
  const ownerLines = (owner.lines ?? []).map((l) => makeLine(`owner:${l.id}`, "owner_line", l.amountPaise, { name: l.name }));

  const totals = finish(
    config,
    {
      lines: [
        makeLine("package_base", "package_base", pkg.basePricePaise),
        ...steps.sums(),
        ...inOrder([...steps.last, ...added]),
        ...(transport ? [transport] : []),
        ...ownerLines,
        ...steps.unknown,
      ],
      mainPriceMissing: pkg.basePricePaise === null || !rateKnown,
      discounts: pkg.discounts,
      today: selection.today,
      eventTypeId: selection.eventTypeId,
    },
    owner,
  );
  return {
    ...totals,
    version: config.version,
    catering: meal.summary,
    included: meal.included,
    issues: issues.list,
    hints: totals.status === "ON_REQUEST" ? [] : meal.hints,
  };
}

/** Special rate per plate minus the engine's rate at the base set (D-033). null when that rate is missing. */
export function packageOffset(config: PricingConfig, base: CateringSelection, specialPerPlatePaise: Paise): Paise | null {
  if (!isCount(base.guests)) return null;
  const { perPlatePaise } = priceCatering(config, base, "", false, new Issues()).summary;
  return perPlatePaise === null ? null : specialPerPlatePaise - perPlatePaise;
}

/** Something that is not there costs nothing. */
const free = makeLine("free", "package_added", 0);

const known = (lines: PriceLine[]): Paise => sum(lines.flatMap((l) => l.amountPaise ?? []));

/** Unpriced lines of one set that the other does not have in the same number: their difference is unknown. */
function unmatched(before: PriceLine[], after: PriceLine[]): PriceLine[] {
  const key = (l: PriceLine) => `${l.id}×${l.qty}`;
  const only = (a: PriceLine[], b: PriceLine[]) => {
    const rest = b.map(key);
    return a.filter((l) => {
      const at = rest.indexOf(key(l));
      if (at >= 0) rest.splice(at, 1);
      return at < 0;
    });
  };
  const missing = (lines: PriceLine[]) => lines.filter((l) => l.amountPaise === null);
  const [old, now] = [missing(before), missing(after)];
  return [...only(now, old), ...only(old, now).filter((l) => !now.some((n) => n.id === l.id))];
}

/** A service with its additional charge as one amount, because the package compares whole services. */
function oneLine(lines: PriceLine[]): PriceLine {
  const [main, extra] = lines;
  if (!extra || main!.amountPaise === null) return main!;
  return { ...main!, amountPaise: main!.amountPaise + (extra.amountPaise ?? 0), qty: main!.qty };
}

const ORDER: LineKind[] = ["counter", "package_added", "package_removed", "package_quantity"];
const inOrder = (lines: PriceLine[]) => [...lines].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));

type StepKind = "package_menu" | "package_premium" | "package_type" | "package_guests";
const STEP_KINDS: StepKind[] = ["package_menu", "package_premium", "package_type", "package_guests"];

/** Collects the differences of every step. */
class Steps {
  private readonly amounts = new Map<LineKind, Paise>();
  /** Lines of the last step, one for each thing added, removed or changed. */
  readonly last: PriceLine[] = [];
  /** Things whose difference cannot be known because a price is missing. */
  readonly unknown: PriceLine[] = [];

  /**
   * Spreads last − first over the steps between them. A step whose own amount is missing joins the
   * next one that is known. Returns false when the first or the last amount is missing.
   */
  spread(values: (Paise | null)[], kinds: LineKind[]): boolean {
    let previous = values[0]!;
    if (previous === null || values.at(-1) === null) return false;
    values.slice(1).forEach((value, i) => {
      if (value === null) return;
      const kind = kinds[i]!;
      this.amounts.set(kind, (this.amounts.get(kind) ?? 0) + value - previous!);
      previous = value;
    });
    return true;
  }

  /** One extra, counter or service through all steps; the last step gets a line of its own. */
  item(states: PriceLine[], kinds: LineKind[]): void {
    const [first, last] = [states[0]!, states.at(-1)!];
    const shown = last === free ? first : last;
    const own = STEP_KINDS.includes(kinds.at(-1) as StepKind) ? null : kinds.at(-1)!;
    const same = first.amountPaise === null && last.amountPaise === null && first.id === last.id && first.qty === last.qty;
    if (same) return;
    if (first.amountPaise === null || last.amountPaise === null) {
      const missing = last.amountPaise === null ? last : shown;
      this.unknown.push({ ...missing, kind: own ?? missing.kind, amountPaise: null });
      return;
    }
    const values = states.map((s) => s.amountPaise);
    if (!own) {
      this.spread(values, kinds);
      return;
    }
    const before = values.slice(0, -1);
    const lastKnown = before.findLast((v) => v !== null)!;
    this.spread(before.at(-1) === null ? [...before.slice(0, -1), lastKnown] : before, kinds.slice(0, -1));
    const difference = last.amountPaise - lastKnown;
    if (difference !== 0) this.last.push({ ...shown, kind: own, amountPaise: difference });
  }

  sums(): PriceLine[] {
    return STEP_KINDS.flatMap((kind) => {
      const amount = this.amounts.get(kind) ?? 0;
      return amount === 0 ? [] : [makeLine(kind, kind, amount)];
    });
  }
}
