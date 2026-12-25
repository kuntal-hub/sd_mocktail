import type { LocalDate } from "../dates";
import { multiply, type Paise, sum } from "../money";
import {
  componentLine,
  componentMode,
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
import { findSlab } from "./slabs";
import { finish } from "./totals";
import {
  type CateringSelection,
  type CateringSummary,
  COMPONENT_KEYS,
  type ComponentKey,
  type OwnerAdjustments,
  type PriceHint,
  type PriceLine,
  type PriceResult,
  type PricingConfig,
  type PricingSelection,
} from "./types";

/**
 * The central pricing engine (§9). One pure function for independent catering, single services, Build
 * My Own Event and the owner's quotations; packages use the same parts in packages.ts. The browser may
 * run it for a preview, the server always runs it again before anything is saved.
 *
 * It never throws for something a person can choose or type: problems come back in `issues`, and a
 * selection with issues must not be saved as final.
 */
export function price(config: PricingConfig, selection: PricingSelection, owner: OwnerAdjustments = {}): PriceResult {
  const issues = new Issues();
  const { guests, catering } = selection;
  const services = selection.services ?? [];
  const ownerLines = (owner.lines ?? []).map((l) => makeLine(`owner:${l.id}`, "owner_line", l.amountPaise, { name: l.name }));

  if (!isCount(guests) || (catering && !isCount(catering.guests))) {
    issues.add("INVALID_GUESTS");
    return onRequest(config, issues);
  }
  if (!catering && services.length === 0 && ownerLines.length === 0) {
    issues.add("NOTHING_SELECTED");
    return onRequest(config, issues);
  }

  const date = eventDay(selection);
  const meal = catering ? priceCatering(config, catering, date, Boolean(selection.zoneId), issues) : null;
  const main = [...services.flatMap((s) => serviceLines(config, s, guests, date, issues)), ...ownerLines];
  const transport = transportLine(config, catering?.type ?? null, selection.zoneId, guests, date, issues);
  const totals = finish(
    config,
    {
      lines: [...(meal?.lines ?? []), ...main, ...(transport ? [transport] : [])],
      mainPriceMissing: meal ? meal.ratePaise === null : main.every((l) => l.amountPaise === null),
      discounts: config.discounts,
      today: selection.today,
      eventTypeId: selection.eventTypeId,
    },
    owner,
  );
  return {
    ...totals,
    version: config.version,
    catering: meal?.summary ?? null,
    included: meal?.included ?? [],
    issues: issues.list,
    hints: totals.status === "ON_REQUEST" ? [] : (meal?.hints ?? []),
  };
}

/** Prices follow the event date; until it is known, today. */
export const eventDay = (s: Pick<PricingSelection, "eventDate" | "today">): LocalDate => s.eventDate || s.today;

export function onRequest(config: PricingConfig, issues: Issues, lines: PriceLine[] = []): PriceResult {
  return {
    status: "ON_REQUEST",
    version: config.version,
    lines,
    totalPaise: null,
    catering: null,
    included: [],
    includedTaxPaise: null,
    issues: issues.list,
    hints: [],
  };
}

export interface CateringParts {
  lines: PriceLine[];
  /** The main rate; null = Price on Request for the whole selection. */
  ratePaise: Paise | null;
  summary: CateringSummary;
  included: ComponentKey[];
  hints: PriceHint[];
}

export function priceCatering(
  config: PricingConfig,
  chosen: CateringSelection,
  date: LocalDate,
  hasZone: boolean,
  issues: Issues,
): CateringParts {
  const { type, guests } = chosen;
  const typeConfig = config.catering.types[type];
  const menu = readMenu(config, chosen.menu, issues);
  const servingOnly = type === "SERVING_ONLY";
  if (!typeConfig.enabled) issues.add("TYPE_NOT_OFFERED", type);
  else if (!servingOnly && menu.itemCount === 0) issues.add("EMPTY_MENU");

  const { ratePaise, anyItems } = typeConfig.enabled
    ? lookupRate(config.catering, type, menu.itemCount, guests)
    : { ratePaise: null, anyItems: true };
  const rate = makeLine(servingOnly ? "serving" : "food", servingOnly ? "serving" : "food", ratePaise === null ? null : multiply(ratePaise, guests), {
    qty: guests,
    unitPaise: ratePaise,
  });
  // Serving Only can never charge for food: not for premium dishes and not for counters (§9.3).
  const premium = servingOnly ? [] : premiumLines(menu.premium, guests);
  const counters = servingOnly ? [] : counterLines(menu.counters, guests, date);
  const separateServing = separateServingLine(type, typeConfig, guests, date);

  const extras = new Map((chosen.components ?? []).map((c) => [c.key, c.qty]));
  const components = [...extras].flatMap(([key, qty]) => {
    // The zone's transport price replaces the general one, so transport is charged once.
    if (key === "transport" && hasZone) return [];
    return componentLine(type, typeConfig, key, { guests, qty, date }, issues) ?? [];
  });

  const included = typeConfig.enabled
    ? COMPONENT_KEYS.filter(
        (key) =>
          componentMode(type, typeConfig, key) === "included" && !(key === "additional_counters" && counters.length > 0),
      )
    : [];
  const surcharge = sum(menu.premium.map((p) => p.surchargePaise ?? 0));
  const surchargeKnown = menu.premium.every((p) => p.surchargePaise !== null);
  const charged = servingOnly || separateServing || components.some((l) => l.component === "serving_staff");
  const plate = servingOnly ? ratePaise : ratePaise !== null && surchargeKnown ? ratePaise + surcharge : null;

  return {
    lines: [rate, ...premium, ...(separateServing ? [separateServing] : []), ...components, ...counters],
    ratePaise,
    included,
    summary: {
      type,
      guests,
      itemCount: menu.itemCount,
      premiumCount: menu.premium.length,
      itemSlab: findSlab(config.catering.itemSlabs, menu.itemCount),
      guestSlab: findSlab(config.catering.guestSlabs, guests),
      tableRatePaise: ratePaise,
      perPlatePaise: plate,
      foodSubtotalPaise: servingOnly ? 0 : plate === null ? null : multiply(plate, guests),
      serving: charged ? "charged" : included.includes("serving_staff") ? "included" : "none",
    },
    hints: ratePaise === null ? [] : hintsFor(config, chosen, menu.itemCount, ratePaise, anyItems, servingOnly ? 0 : surcharge),
  };
}

function hintsFor(
  config: PricingConfig,
  { type, guests }: CateringSelection,
  itemCount: number,
  ratePaise: Paise,
  anyItems: boolean,
  surchargePaise: Paise,
): PriceHint[] {
  const hints: PriceHint[] = [];
  const slab = findSlab(config.catering.itemSlabs, itemCount);
  if (!anyItems && slab && slab.max !== null) {
    if (itemCount < slab.max) {
      hints.push({ kind: "ITEMS_LEFT", count: slab.max - itemCount });
    } else {
      const next = lookupRate(config.catering, type, itemCount + 1, guests).ratePaise;
      if (next !== ratePaise) hints.push({ kind: "SLAB_FULL", nextRatePaise: next });
    }
  }
  const guestSlab = findSlab(config.catering.guestSlabs, guests);
  if (guestSlab && guestSlab.max !== null) {
    const more = guestSlab.max + 1;
    const next = lookupRate(config.catering, type, itemCount, more).ratePaise;
    if (next !== null && isCount(more) && multiply(next + surchargePaise, more) < multiply(ratePaise + surchargePaise, guests)) {
      hints.push({ kind: "MORE_GUESTS_CHEAPER", moreGuests: more - guests, ratePaise: next });
    }
  }
  return hints;
}
