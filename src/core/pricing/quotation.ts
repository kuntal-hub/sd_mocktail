import { type Bp, type Paise, percentOf, roundToRupee, sum } from "../money";
import { price } from "./engine";
import { pricePackage } from "./packages";
import { finish } from "./totals";
import type {
  IssueCode,
  LineKind,
  OwnerAdjustments,
  PackageForPricing,
  PriceIssue,
  PriceLine,
  PriceResult,
  PricingConfig,
  PricingSelection,
} from "./types";

/**
 * The price of a quotation (§15.3): the engine's lines, the owner's own amounts for some of them, the
 * owner's extra lines and discount, then tax and rounding exactly as everywhere else. Knows no cost.
 */
export interface QuotationAdjustments extends OwnerAdjustments {
  /** The owner's price for one engine line, by line id (QT-02). */
  overrides?: Readonly<Record<string, Paise>>;
}

/** Lines that are worked out from the others, so they have no cost and cannot be overridden. */
const DERIVED: ReadonlySet<LineKind> = new Set(["discount", "owner_discount", "tax", "rounding", "floor"]);
export const isDerivedLine = (line: Pick<PriceLine, "kind">): boolean => DERIVED.has(line.kind);

/** The package itself and everything that changes it. What was added to it is a line like any other. */
export const isPackagePart = (line: Pick<PriceLine, "kind">): boolean => line.kind.startsWith("package_") && line.kind !== "package_added";

/**
 * Problems that the owner's own price cannot solve. The others ("fewer than your minimum") are the
 * owner's limits for customers, so a line that has an amount may go into a quotation anyway.
 */
const ALWAYS_BLOCKS: ReadonlySet<IssueCode> = new Set([
  "NOTHING_SELECTED",
  "EMPTY_MENU",
  "INVALID_GUESTS",
  "TYPE_NOT_OFFERED",
  "COMPONENT_NOT_OFFERED",
  "ITEM_UNAVAILABLE",
]);

export interface QuotationTotals {
  /** Before discounts, with tax and rounding: gross − discount = total (§16.2). */
  grossPaise: Paise;
  discountPaise: Paise;
  /** Charged or contained tax. */
  taxPaise: Paise;
  totalPaise: Paise;
}

export interface QuotationPrice extends Pick<PriceResult, "version" | "lines" | "catering" | "included" | "includedTaxPaise" | "hints"> {
  /** null while nothing has a price. With missing prices it covers only the known part. */
  totals: QuotationTotals | null;
  /** Ids of the lines whose amount is the owner's own. */
  overridden: string[];
  /** Lines without a price: Price on Request, never 0. */
  missing: string[];
  issues: PriceIssue[];
  /** QT-05: everything is priced and nothing blocks sending. */
  ready: boolean;
}

/** With `pkg` the price starts from the package (§9.6), and only the package's own offers apply. */
export function priceQuotation(
  config: PricingConfig,
  selection: PricingSelection,
  owner: QuotationAdjustments = {},
  pkg: PackageForPricing | null = null,
): QuotationPrice {
  const { overrides = {}, ...adjustments } = owner;
  const plain = { lines: adjustments.lines, noAutomaticDiscount: true };
  const base = pkg ? pricePackage(config, pkg, selection, plain) : price(config, selection, plain);
  const overridden: string[] = [];
  const lines = base.lines
    .filter((l) => !isDerivedLine(l))
    .map((line) => {
      const own = Object.hasOwn(overrides, line.id) && line.kind !== "owner_line" ? overrides[line.id]! : null;
      if (own === null) return line;
      overridden.push(line.id);
      // A price per piece that no longer explains the amount would mislead the customer.
      return { ...line, amountPaise: own, unitPaise: null, minimumApplied: false };
    });
  const { lines: all, totalPaise, includedTaxPaise } = finish(
    config,
    {
      lines,
      mainPriceMissing: lines.every((l) => l.amountPaise === null),
      discounts: pkg ? pkg.discounts : config.discounts,
      today: selection.today,
      eventTypeId: selection.eventTypeId,
    },
    adjustments,
  );
  const missing = all.filter((l) => l.amountPaise === null).map((l) => l.id);
  const issues = base.issues.filter((i) => ALWAYS_BLOCKS.has(i.code) || !coveredByOverride(i, overridden));
  const amountOf = (...kinds: LineKind[]) => sum(all.flatMap((l) => (kinds.includes(l.kind) ? (l.amountPaise ?? 0) : [])));
  const discountPaise = 0 - amountOf("discount", "owner_discount");
  return {
    version: base.version,
    lines: all,
    catering: base.catering,
    included: base.included,
    includedTaxPaise,
    hints: base.hints,
    totals:
      totalPaise === null
        ? null
        : { grossPaise: totalPaise + discountPaise, discountPaise, taxPaise: includedTaxPaise ?? amountOf("tax"), totalPaise },
    overridden,
    missing,
    issues,
    ready: totalPaise !== null && missing.length === 0 && !base.issues.some((i) => ALWAYS_BLOCKS.has(i.code)),
  };
}

const coveredByOverride = (issue: PriceIssue, overridden: string[]) =>
  issue.ref !== null && overridden.some((id) => id.split(":").includes(issue.ref!));

/** The advance that confirms the booking: a share of the total in whole rupees, or the owner's amount. */
export function advanceOf(totalPaise: Paise, advance: { kind: "percent"; bp: Bp } | { kind: "fixed"; paise: Paise }): Paise {
  const amount = advance.kind === "percent" ? roundToRupee(percentOf(totalPaise, advance.bp)).total : advance.paise;
  return Math.max(0, Math.min(amount, totalPaise));
}

export type LineChange = "added" | "removed" | "changed" | "same";

/** What is different between two revisions, line by line, for highlighting. */
export function compareQuotationLines<L extends { id: string; amountPaise: Paise | null; qty: number | null }>(
  before: readonly L[],
  after: readonly L[],
): { line: L; previous: L | null; change: LineChange }[] {
  const old = new Map(before.map((l) => [l.id, l]));
  const now = new Set(after.map((l) => l.id));
  return [
    ...after.map((line) => {
      const previous = old.get(line.id) ?? null;
      const change: LineChange = !previous ? "added" : previous.amountPaise === line.amountPaise && previous.qty === line.qty ? "same" : "changed";
      return { line, previous, change };
    }),
    ...before.filter((l) => !now.has(l.id)).map((line) => ({ line, previous: line, change: "removed" as const })),
  ];
}
