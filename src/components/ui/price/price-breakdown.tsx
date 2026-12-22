"use client";

import { useTranslations } from "next-intl";
import type * as React from "react";
import { formatINR, type Paise } from "@/core/money";
import { cn } from "@/lib/utils";
import { PriceDisplay, type PriceView } from "./price-display";

/**
 * Line-by-line estimate (§9.5): food subtotal, serving, counters, other charges, discount, total.
 * A line without a price says "On request", never ₹0. Lines and total come from the engine's DTO.
 */
export interface PriceLine {
  id: string;
  label: React.ReactNode;
  /** null = on request; negative = discount */
  amount: Paise | null;
  detail?: React.ReactNode;
}

export function PriceBreakdown({ lines, total, className }: { lines: PriceLine[]; total: PriceView; className?: string }) {
  const t = useTranslations("ui.price");
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <dl className="flex flex-col divide-y divide-line">
        {lines.map((line) => (
          <div key={line.id} className="flex items-start justify-between gap-4 py-2.5">
            <dt className="flex flex-col">
              <span>{line.label}</span>
              {line.detail ? <span className="text-small text-charcoal-muted">{line.detail}</span> : null}
            </dt>
            <dd className={cn("shrink-0 text-right tabular-nums", line.amount === null ? "text-charcoal-muted" : line.amount < 0 ? "text-success" : "text-charcoal")}>
              {line.amount === null ? t("lineOnRequest") : formatINR(line.amount)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex items-start justify-between gap-4 border-t-2 border-forest pt-3">
        <span className="font-medium text-forest">{t("total")}</span>
        <PriceDisplay price={total} size="lg" animate announce className="items-end text-right" />
      </div>
      <p className="text-small text-charcoal-muted">{t("estimateNote")}</p>
    </div>
  );
}
