"use client";

import * as React from "react";
import { formatINR, type Paise, parseRupees } from "@/core/money";
import { cn } from "@/lib/utils";
import { fieldBase } from "./input";

/**
 * Money field (DESIGN-SYSTEM §6.1): the person types rupees ("1,14,000" or "250.50"); the value
 * given back is integer paise, or null while the text is empty or not a valid amount. On blur the
 * text is regrouped the Indian way. The server re-parses and recalculates; this is only input.
 */
export interface MoneyInputProps extends Omit<React.ComponentProps<"input">, "type" | "value" | "defaultValue" | "onChange"> {
  value: Paise | null;
  onValueChange: (paise: Paise | null) => void;
}

function toText(paise: Paise | null): string {
  return paise === null ? "" : formatINR(paise, { symbol: false });
}

export function MoneyInput({ value, onValueChange, className, onBlur, ...props }: MoneyInputProps) {
  const [text, setText] = React.useState(() => toText(value));
  const [emitted, setEmitted] = React.useState<Paise | null>(value);

  // Follow outside changes (a reset, a loaded record) without fighting the person's typing:
  // the "adjust state while rendering" pattern from the React docs.
  if (value !== emitted) {
    setEmitted(value);
    setText(toText(value));
  }

  return (
    <div className={cn("relative w-full", className)}>
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-body text-charcoal-muted">
        {"₹"}
      </span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        onChange={(e) => {
          const next = e.target.value.replace(/[^\d.,]/g, "");
          setText(next);
          const paise = next.trim() === "" ? null : parseRupees(next);
          setEmitted(paise);
          onValueChange(paise);
        }}
        onBlur={(e) => {
          const paise = parseRupees(text);
          if (paise !== null) setText(toText(paise));
          onBlur?.(e);
        }}
        className={cn(fieldBase, "h-11 pl-7 text-right tabular-nums")}
        {...props}
      />
    </div>
  );
}
