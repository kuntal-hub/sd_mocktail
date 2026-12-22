"use client";

import * as React from "react";
import { PourLine } from "@/components/brand/alpona";
import { DUR, EASE, gsap, useGSAP } from "./gsap";
import { observeOnce } from "./in-view";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * Draws the gold pour line once when it first comes into view (DESIGN-SYSTEM §4, ease "pour").
 * The line is decorative and fully drawn in the server HTML; reduced motion leaves it drawn.
 * Every path inside uses pathLength="1", so the dash maths is the same at any size.
 */
export function PourLineDraw({ className }: { className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  useGSAP(
    (_ctx, contextSafe) => {
      const root = ref.current;
      if (!root || reduced) return;
      const paths = root.querySelectorAll("path");
      gsap.set(paths, { strokeDasharray: 1, strokeDashoffset: 1 });
      const draw = contextSafe!(() => {
        gsap.to(paths, { strokeDashoffset: 0, duration: DUR.draw, ease: EASE.pour });
      });
      return observeOnce(root, draw);
    },
    { scope: ref, dependencies: [reduced] },
  );
  return (
    <span ref={ref} className="contents" data-pour-line-draw="">
      <PourLine className={className} />
    </span>
  );
}
