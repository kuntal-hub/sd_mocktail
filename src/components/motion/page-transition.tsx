"use client";

import * as React from "react";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * Page transition (MOT-01): a 360 ms fade and 12 px rise when a page is reached by in-app
 * navigation. Use it in a route `template.tsx`, which remounts on every navigation.
 * - The first page of a visit is not animated, so the first paint and LCP are never delayed.
 * - It starts after the new page has rendered, so it never holds navigation back.
 * - Reduced motion: no animation.
 * - A plain CSS transition: it is on every public page, so it must not bring GSAP along (§5.7).
 */
let firstPageShown = false;

export function PageTransition({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  React.useLayoutEffect(() => {
    if (!firstPageShown) {
      firstPageShown = true;
      return;
    }
    const el = ref.current;
    if (!el || reduced) return;
    el.style.cssText = "opacity:0;transform:translateY(12px)";
    void el.offsetHeight; // the browser has to see the start before it can move to the end
    el.style.cssText = "opacity:1;transform:none;transition:opacity var(--dur-page) var(--ease-out),transform var(--dur-page) var(--ease-out)";
    const clear = () => el.removeAttribute("style");
    const done = window.setTimeout(clear, 500);
    return () => {
      window.clearTimeout(done);
      clear();
    };
    // Once per mounted page; a later change of the motion setting must not play it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
