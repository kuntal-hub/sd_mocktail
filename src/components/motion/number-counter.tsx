"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * Animates a number from its previous value to the new one (MOT-06): prices and dashboard totals.
 * - The moving digits are hidden from screen readers; a separate text holds the final value, and
 *   with `announce` it is a polite live region, so only the end result is read out (A11Y-04).
 * - Reduced motion: the new value appears at once.
 * - A plain requestAnimationFrame tween (ease-out, 450 ms): no animation library is loaded for it.
 * `format` turns the current number into text; it receives whole intermediate values.
 */
export interface NumberCounterProps {
  value: number;
  format: (value: number) => string;
  /** rounding step for in-between values, e.g. 100 to move in whole rupees when value is paise */
  step?: number;
  durationMs?: number;
  announce?: boolean;
  className?: string;
}

export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** The value shown at progress t (0..1) between from and to, snapped to `step`. Exact at t = 1. */
export function tweenValue(from: number, to: number, t: number, step = 1): number {
  if (t >= 1) return to;
  const raw = from + (to - from) * easeOutCubic(Math.max(0, t));
  return Math.round(raw / step) * step;
}

export function NumberCounter({ value, format, step = 1, durationMs = 450, announce = false, className }: NumberCounterProps) {
  const reduced = useReducedMotion();
  const [shown, setShown] = React.useState(value);
  const fromRef = React.useRef(value);

  React.useEffect(() => {
    const from = fromRef.current;
    fromRef.current = value;
    if (reduced || from === value) {
      setShown(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / durationMs;
      setShown(tweenValue(from, value, t, step));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced, durationMs, step]);

  return (
    <span className={cn("tabular-nums", className)}>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only" aria-live={announce ? "polite" : undefined} aria-atomic="true">
        {format(value)}
      </span>
    </span>
  );
}
