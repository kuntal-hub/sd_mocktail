"use client";

import { ChevronUpIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { Dialog, DialogDescription, DialogTitle, DialogTrigger, SheetContent } from "../dialog";
import { PriceDisplay, type PriceView } from "./price-display";

/**
 * PriceSummaryBar (RESP-04; DESIGN-SYSTEM §6.3): under 768 px a sticky bottom bar with the
 * estimate and a button that opens the full breakdown in a bottom sheet; from 768 px up the same
 * content sits in a sticky side card. The builders (Phases 5 and 6) pass the breakdown and action.
 * Shell only: the numbers come from the engine through the page, never from here.
 */
export interface PriceSummaryBarProps {
  price: PriceView;
  /** usually <PriceBreakdown /> */
  breakdown: React.ReactNode;
  /** the next step, e.g. "Continue" */
  action?: React.ReactNode;
  className?: string;
}

export function PriceSummaryBar({ price, breakdown, action, className }: PriceSummaryBarProps) {
  const t = useTranslations("ui.price");
  return (
    <>
      {/* Mobile: fixed bar + bottom sheet */}
      <div
        data-slot="price-summary-bar"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-float md:hidden",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <Dialog>
            <DialogTrigger className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
              <span className="flex min-w-0 flex-col">
                <span className="text-caption text-charcoal-muted">{t("total")}</span>
                <PriceDisplay price={price} size="sm" animate showItems={false} />
              </span>
              <ChevronUpIcon className="size-5 shrink-0 text-forest" aria-hidden="true" />
              <span className="sr-only">{t("showBreakdown")}</span>
            </DialogTrigger>
            <SheetContent side="bottom">
              <DialogTitle className="text-h4">{t("breakdown")}</DialogTitle>
              <DialogDescription className="sr-only">{t("estimateNote")}</DialogDescription>
              {breakdown}
            </SheetContent>
          </Dialog>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      </div>
      {/* Tablet and desktop: sticky side card */}
      <aside aria-label={t("breakdown")} className={cn("sticky top-6 hidden flex-col gap-5 rounded-panel border border-line bg-white p-6 md:flex", className)}>
        <h2 className="font-display text-h4 text-forest">{t("breakdown")}</h2>
        {breakdown}
        {action}
      </aside>
    </>
  );
}
