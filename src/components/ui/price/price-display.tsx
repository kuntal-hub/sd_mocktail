"use client";

import { useLocale, useTranslations } from "next-intl";
import { NumberCounter } from "@/components/motion/number-counter";
import { intlLocale } from "@/core/dates";
import { formatINR, type Paise } from "@/core/money";
import { cn } from "@/lib/utils";

/**
 * What the pricing engine returned, as the browser may see it (DTO, no cost fields).
 * PRICED: a total. PARTIAL: known lines summed, the unknown ones named. ON_REQUEST: no total.
 * Built from `core/pricing` results only; this component never calculates a price.
 */
export type PriceView =
  | { status: "PRICED"; total: Paise }
  | { status: "PARTIAL"; total: Paise; onRequest: string[] }
  | { status: "ON_REQUEST" };

export interface PriceDisplayProps {
  price: PriceView;
  size?: "sm" | "md" | "lg" | "xl";
  /** "From ₹X" for public starting prices (IMP-09); "₹X per plate" for plate rates */
  framing?: "total" | "from" | "perPlate";
  /** animate between old and new totals (builders, summaries) */
  animate?: boolean;
  /** read the final amount out when it changes (live price panels) */
  announce?: boolean;
  /** list the items that are on request under a PARTIAL total */
  showItems?: boolean;
  /** add "Estimate. Final price is confirmed in your quotation." under the amount */
  estimate?: boolean;
  className?: string;
}

const SIZE: Record<NonNullable<PriceDisplayProps["size"]>, string> = {
  sm: "text-body",
  md: "text-h4",
  lg: "text-h3",
  xl: "text-h2",
};

export function PriceDisplay({ price, size = "md", framing = "total", animate = false, announce = false, showItems = true, estimate = false, className }: PriceDisplayProps) {
  const t = useTranslations("ui.price");
  const locale = useLocale() as "en" | "bn";

  if (price.status === "ON_REQUEST") {
    return (
      <span data-slot="price" data-status="ON_REQUEST" className={cn("inline-flex flex-col gap-1", className)}>
        <span className={cn("font-medium text-forest", size === "sm" ? "text-body" : "text-lead")}>{t("onRequest")}</span>
      </span>
    );
  }

  const frame = (amount: string) => (framing === "from" ? t("from", { amount }) : framing === "perPlate" ? t("perPlate", { amount }) : amount);
  const format = (paise: number) => {
    const amount = frame(formatINR(paise));
    return price.status === "PARTIAL" ? t("partial", { amount }) : amount;
  };
  const items =
    price.status === "PARTIAL" && showItems && price.onRequest.length > 0
      ? new Intl.ListFormat(intlLocale(locale), { type: "conjunction" }).format(price.onRequest)
      : null;

  return (
    <span data-slot="price" data-status={price.status} className={cn("inline-flex flex-col gap-1", className)}>
      <span className={cn("font-sans font-semibold text-forest tabular-nums", SIZE[size], price.status === "PARTIAL" && size !== "sm" && "text-h4")}>
        {animate ? <NumberCounter value={price.total} format={format} step={100} announce={announce} /> : <span aria-live={announce ? "polite" : undefined}>{format(price.total)}</span>}
      </span>
      {items ? <span className="text-small text-charcoal-muted">{t("onRequestItems", { items })}</span> : null}
      {estimate ? <span className="text-small text-charcoal-muted">{t("estimateNote")}</span> : null}
    </span>
  );
}
