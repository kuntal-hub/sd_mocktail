"use client";

import * as React from "react";

/** True if the element is at least partly inside the viewport right now. */
export function isInViewport(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < (window.innerHeight || document.documentElement.clientHeight);
}

/**
 * Calls `onEnter` the first time the element scrolls into view, then stops watching.
 * Returns a disconnect function. Without IntersectionObserver it calls `onEnter` at once.
 */
export function observeOnce(el: Element, onEnter: () => void, rootMargin = "0px 0px -10% 0px"): () => void {
  if (typeof IntersectionObserver === "undefined") {
    onEnter();
    return () => {};
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        onEnter();
      }
    },
    { rootMargin },
  );
  io.observe(el);
  return () => io.disconnect();
}

/** React form of observeOnce: becomes true once and stays true (first-view effects). */
export function useInViewOnce<T extends Element>(ref: React.RefObject<T | null>, rootMargin?: string): boolean {
  const [seen, setSeen] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    return observeOnce(el, () => setSeen(true), rootMargin);
  }, [ref, rootMargin, seen]);
  return seen;
}
