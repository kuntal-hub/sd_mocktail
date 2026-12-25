import type { LocalDate } from "../dates";
import { type Paise, percentOf, proportion, roundToRupee, sum } from "../money";
import { makeLine, withUniqueIds } from "./parts";
import type { Discount, OwnerAdjustments, PriceLine, PricingConfig } from "./types";

/** What an offer takes off this amount; 0 when it does not apply (§9.4). */
export function discountAmount(
  discount: Discount,
  { subtotalPaise, today, eventTypeId }: { subtotalPaise: Paise; today: LocalDate; eventTypeId?: string | null },
): Paise {
  const running = (!discount.validFrom || today >= discount.validFrom) && (!discount.validTo || today <= discount.validTo);
  const forEvent = discount.eventTypeIds.length === 0 || discount.eventTypeIds.includes(eventTypeId ?? "");
  if (!running || !forEvent || subtotalPaise < (discount.minOrderPaise ?? 0)) return 0;
  return Math.min(valueOf(discount, subtotalPaise), discount.capPaise ?? subtotalPaise);
}

function valueOf(
  d: { kind: "percent" | "fixed"; valueBp?: number | null; valuePaise?: Paise | null },
  amountPaise: Paise,
): Paise {
  const value = d.kind === "percent" ? percentOf(amountPaise, d.valueBp ?? 0) : (d.valuePaise ?? 0);
  return Math.max(0, Math.min(value, amountPaise));
}

export interface Totals {
  status: "PRICED" | "PARTIAL" | "ON_REQUEST";
  lines: PriceLine[];
  totalPaise: Paise | null;
  includedTaxPaise: Paise | null;
}

/**
 * Discounts, tax and rounding, in that order, each as its own line (D-034, D-036). The known lines
 * always add up exactly to the total, and the total never goes below zero.
 */
export function finish(
  config: Pick<PricingConfig, "tax">,
  input: { lines: PriceLine[]; mainPriceMissing: boolean; discounts: readonly Discount[]; today: LocalDate; eventTypeId?: string | null },
  owner: OwnerAdjustments = {},
): Totals {
  const lines = withUniqueIds(input.lines);
  if (input.mainPriceMissing) return { status: "ON_REQUEST", lines, totalPaise: null, includedTaxPaise: null };

  const add = (line: PriceLine) => {
    if (line.amountPaise !== 0) lines.push(line);
  };
  let net = sum(lines.flatMap((l) => l.amountPaise ?? []));
  if (net < 0) {
    add(makeLine("floor", "floor", -net));
    net = 0;
  }

  if (!owner.noAutomaticDiscount) {
    const offers = input.discounts.map((d) => ({ d, off: discountAmount(d, { ...input, subtotalPaise: net }) }));
    const best = offers.reduce<(typeof offers)[number] | null>((a, b) => (b.off > (a?.off ?? 0) ? b : a), null);
    if (best) {
      add(makeLine(`discount:${best.d.id}`, "discount", -best.off, { name: best.d.name }));
      net -= best.off;
    }
  }
  if (owner.discount) {
    const off = valueOf(owner.discount, net);
    add(makeLine("owner_discount", "owner_discount", -off, { name: owner.discount.name }));
    net -= off;
  }

  const { enabled, rateBp, pricesIncludeTax, label } = config.tax;
  let includedTaxPaise: Paise | null = null;
  if (enabled && pricesIncludeTax) {
    includedTaxPaise = proportion(net, rateBp, 10_000 + rateBp);
  } else if (enabled) {
    const tax = percentOf(net, rateBp);
    add(makeLine("tax", "tax", tax, { name: label }));
    net += tax;
  }

  const { total, adjustment } = roundToRupee(net);
  add(makeLine("rounding", "rounding", adjustment));
  const status = lines.some((l) => l.amountPaise === null) ? "PARTIAL" : "PRICED";
  return { status, lines, totalPaise: total, includedTaxPaise };
}
