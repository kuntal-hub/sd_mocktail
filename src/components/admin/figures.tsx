import type * as React from "react";
import { HelpTip } from "@/components/ui/help-tip";
import { DEFINITIONS, type FigureKey } from "@/core/finance";
import { formatINR, type Paise } from "@/core/money";
import { cn } from "@/lib/utils";

/** The name of a figure with its definition behind a "?" (section 16.2). Every figure on an owner screen uses it. */
export function FigureLabel({ figure }: { figure: FigureKey }) {
  const { label, text } = DEFINITIONS[figure];
  return (
    <span className="inline-flex items-center gap-1.5">
      {label}
      <HelpTip label={`What is "${label}"?`}>{text}</HelpTip>
    </span>
  );
}

export interface FigureItem {
  figure: FigureKey;
  amountPaise: Paise;
  /** a few words under the amount */
  note?: React.ReactNode;
}

/** The main figures of a page. The amounts come from core/finance; nothing is added up here. */
export function Figures({ items, className }: { items: FigureItem[]; className?: string }) {
  return (
    <dl
      className={cn(
        "grid overflow-hidden rounded-panel border border-line bg-white max-sm:divide-y max-sm:divide-line sm:auto-cols-fr sm:grid-flow-col sm:divide-x sm:divide-line",
        className,
      )}
    >
      {items.map(({ figure, amountPaise, note }) => (
        <div key={figure} className="flex flex-col gap-1 p-4 max-sm:py-3">
          <dt className="text-small text-charcoal-muted">
            <FigureLabel figure={figure} />
          </dt>
          <dd className="text-h4 font-semibold wrap-anywhere text-forest tabular-nums">{formatINR(amountPaise)}</dd>
          {note ? <dd className="text-small text-charcoal-muted">{note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
