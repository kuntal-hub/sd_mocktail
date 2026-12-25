"use client";

import * as React from "react";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";

/**
 * Moves its row sideways while the visitor scrolls down (LP-06), on wide screens only. Without
 * JavaScript, with reduced motion and on phones the same list is simply read from top to bottom or
 * swiped. The scroll code is fetched when the section comes near.
 */
export function Journey({ children, className, rowClassName }: { children: React.ReactNode; className?: string; rowClassName?: string }) {
  const root = React.useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  React.useEffect(() => {
    const el = root.current;
    const row = el?.querySelector<HTMLElement>("[data-row]");
    const wide = window.matchMedia("(min-width: 1024px) and (min-height: 600px)");
    if (!el || !row || reduced || !wide.matches) return;
    let undo = () => {};
    let ended = false;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        near.disconnect();
        const scroll = import("@/components/motion/scroll").then((m) => m.loadScrollTrigger());
        void Promise.all([scroll, import("@/components/motion/gsap")]).then(([ScrollTrigger, { gsap }]) => {
          if (ended) return;
          const far = () => Math.max(0, row.scrollWidth - el.clientWidth);
          const media = gsap.matchMedia();
          media.add("(min-width: 1024px) and (min-height: 600px)", () => {
            row.scrollLeft = 0;
            row.style.overflow = "visible";
            const move = gsap.to(row, {
              x: () => -far(),
              ease: "none",
              scrollTrigger: { trigger: el, start: "center center", end: () => `+=${far()}`, pin: true, scrub: 0.4, invalidateOnRefresh: true },
            });
            // Tabbing to a link that is still to the right scrolls the page to it.
            const onFocus = (event: FocusEvent) => {
              const target = event.target as HTMLElement;
              const box = target.getBoundingClientRect();
              const st = move.scrollTrigger;
              if (!st || (box.left >= 0 && box.right <= window.innerWidth)) return;
              const along = Math.min(far(), Math.max(0, box.left - row.getBoundingClientRect().left - window.innerWidth / 3));
              window.scrollTo({ top: st.start + along });
            };
            row.addEventListener("focusin", onFocus);
            return () => {
              row.removeEventListener("focusin", onFocus);
              row.style.overflow = "";
            };
          });
          ScrollTrigger.refresh();
          undo = () => media.revert();
        });
      },
      { rootMargin: "800px 0px" },
    );
    near.observe(el);
    return () => {
      ended = true;
      near.disconnect();
      undo();
    };
  }, [reduced]);
  return (
    <div ref={root} className={className}>
      <ul data-row="" className={rowClassName}>
        {children}
      </ul>
    </div>
  );
}
