"use client";

import * as React from "react";
import { PourLine } from "@/components/brand/alpona";
import { observeOnce } from "./in-view";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * Draws the gold pour line once when it first comes into view (DESIGN-SYSTEM §4, ease "pour").
 * The line is decorative and fully drawn in the server HTML; reduced motion leaves it drawn.
 * Every path inside uses pathLength="1", so the dash maths is the same at any size.
 * A plain CSS transition, so a page does not load GSAP for one line.
 */
export function PourLineDraw({ className }: { className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  React.useEffect(() => {
    const root = ref.current;
    if (!root || reduced) return;
    const paths = root.querySelectorAll("path");
    const style = (css: string) => {
      for (const p of paths) p.style.cssText = css;
    };
    style("stroke-dasharray:1;stroke-dashoffset:1");
    const stop = observeOnce(root, () => style("stroke-dasharray:1;stroke-dashoffset:0;transition:stroke-dashoffset 900ms var(--ease-pour)"));
    return () => {
      stop();
      style("");
    };
  }, [reduced]);
  return (
    <span ref={ref} className="contents" data-pour-line-draw="">
      <PourLine className={className} />
    </span>
  );
}
