"use client";

import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * SegmentedControl: pick one of a few options (Veg / Non-veg, Day / Week). Pill radius (§3.4).
 * A single-select toggle group, so arrow keys move between options. Picking the selected option
 * again keeps it (a segmented control always has a value).
 */
export interface SegmentedControlProps extends Omit<React.ComponentProps<"div">, "defaultValue" | "dir"> {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  /** names the group for screen readers */
  "aria-label": string;
}

function SegmentedControl({ className, value, onValueChange, ...props }: SegmentedControlProps) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="segmented-control"
      type="single"
      value={value}
      onValueChange={(v) => {
        if (v) onValueChange(v);
      }}
      className={cn("inline-flex max-w-full gap-1 overflow-x-auto rounded-pill border border-line-strong bg-white p-1", className)}
      {...props}
    />
  );
}

function SegmentedControlItem({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="segmented-control-item"
      className={cn(
        "inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-pill px-4 text-small font-medium whitespace-nowrap text-charcoal pointer-coarse:min-h-11",
        "hover:bg-ivory-deep data-[state=on]:bg-forest data-[state=on]:text-ivory disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { SegmentedControl, SegmentedControlItem };
