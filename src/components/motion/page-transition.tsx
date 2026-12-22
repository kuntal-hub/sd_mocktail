"use client";

import * as React from "react";
import { DUR, EASE, gsap, useGSAP } from "./gsap";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * Page transition (MOT-01): a 220 ms fade and 8 px rise when a page is reached by in-app
 * navigation. Use it in a route `template.tsx`, which remounts on every navigation.
 * - The first page of a visit is not animated, so the first paint and LCP are never delayed.
 * - It starts after the new page has rendered, so it never holds navigation back.
 * - Reduced motion: no animation.
 */
let firstPageShown = false;

export function PageTransition({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useGSAP(
    () => {
      if (!firstPageShown) {
        firstPageShown = true;
        return;
      }
      if (reduced || !ref.current) return;
      gsap.from(ref.current, { opacity: 0, y: 8, duration: DUR.page, ease: EASE.out, clearProps: "opacity,transform" });
    },
    { scope: ref },
  );
  return (
    <div ref={ref} className={className} data-page-transition="">
      {children}
    </div>
  );
}

/** Test hook: forget that the first page was shown. */
export function resetPageTransitionForTests() {
  firstPageShown = false;
}
