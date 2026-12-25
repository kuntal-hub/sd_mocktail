import type { PriceView } from "@/components/ui/price/price-display";
import type { FromPrice, PriceLine, PriceResult } from "@/core/pricing";

/** The engine's result as the price components take it (D-086). `label` names a line in the reader's language. */
export function toPriceView(result: Pick<PriceResult, "status" | "totalPaise" | "lines">, label: (line: PriceLine) => string): PriceView {
  if (result.status === "ON_REQUEST" || result.totalPaise === null) return { status: "ON_REQUEST" };
  if (result.status === "PRICED") return { status: "PRICED", total: result.totalPaise };
  const missing = result.lines.filter((l) => l.amountPaise === null).map(label);
  return { status: "PARTIAL", total: result.totalPaise, onRequest: [...new Set(missing)] };
}

/** A "From" price for lists and pages; no price is always "Price on Request". */
export const fromPriceView = (from: FromPrice | null): PriceView =>
  from ? { status: "PRICED", total: from.paise } : { status: "ON_REQUEST" };

/** What a line is called: its own name, else the translated word for its component or kind. */
export function lineLabel(
  line: PriceLine,
  locale: "en" | "bn",
  t: (key: `components.${NonNullable<PriceLine["component"]>}` | `lines.${PriceLine["kind"]}`) => string,
): string {
  if (line.name) return line.name[locale] || line.name.en;
  return line.component ? t(`components.${line.component}`) : t(`lines.${line.kind}`);
}
