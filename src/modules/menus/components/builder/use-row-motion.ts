"use client";

import * as React from "react";
import { DUR, gsap, useGSAP } from "@/components/motion/gsap";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";

/**
 * Rows of a list settle into their new places after a change, and a new row lands from just above
 * (DESIGN-SYSTEM §5: motion answers what the person did). Only transform and opacity move.
 * `order` names the rows as they are now, for example the slot keys joined with a space.
 */
export function useRowMotion(root: React.RefObject<HTMLElement | null>, order: string): void {
  const reduced = useReducedMotion();
  const last = React.useRef<Map<string, number> | null>(null);
  useGSAP(
    () => {
      const rows = [...(root.current?.querySelectorAll<HTMLElement>("[data-slot-key]") ?? [])];
      const base = root.current?.getBoundingClientRect().top ?? 0;
      const now = new Map(rows.map((el) => [el.dataset.slotKey!, el.getBoundingClientRect().top - base]));
      const before = last.current;
      last.current = now;
      if (!before || reduced) return;
      for (const el of rows) {
        const key = el.dataset.slotKey!;
        const from = before.get(key);
        if (from === undefined) {
          // Many new rows at once are a whole new menu, not one dish.
          if (now.size - before.size <= 2) gsap.from(el, { y: -14, autoAlpha: 0, duration: DUR.panel, clearProps: "all" });
        } else if (Math.abs(from - now.get(key)!) > 1) {
          gsap.from(el, { y: from - now.get(key)!, duration: DUR.panel, clearProps: "transform" });
        }
      }
    },
    { dependencies: [order, reduced], scope: root },
  );
}
