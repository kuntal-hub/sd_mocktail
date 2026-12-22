"use client";

import * as React from "react";
import { DUR, EASE, gsap, STAGGER, useGSAP } from "./gsap";
import { isInViewport, observeOnce } from "./in-view";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * First-view entrances (MOT-02, MOT-13). Progressive enhancement:
 * - The server HTML is fully visible, so content reads without JavaScript.
 * - Elements already on screen when the page starts are left alone (no flash, no LCP delay).
 * - Elements below the fold are faded down before they are ever seen, then rise in once.
 * - Only opacity and transform move, and nothing is hidden from screen readers.
 * - Reduced motion: nothing animates.
 */
type Tag = "div" | "section" | "ul" | "ol" | "li" | "article" | "header" | "footer" | "p" | "span";

interface Props {
  children: React.ReactNode;
  as?: Tag;
  className?: string;
  /** rise distance in px */
  y?: number;
}

function useFirstView(
  ref: React.RefObject<HTMLElement | null>,
  targets: (root: HTMLElement) => Element[] | Element,
  y: number,
  stagger: number,
) {
  const reduced = useReducedMotion();
  useGSAP(
    (_ctx, contextSafe) => {
      const root = ref.current;
      if (!root || reduced || isInViewport(root)) return;
      const items = targets(root);
      gsap.set(items, { opacity: 0, y });
      const play = contextSafe!(() => {
        gsap.to(items, { opacity: 1, y: 0, duration: DUR.panel, ease: EASE.out, stagger, clearProps: "opacity,transform" });
      });
      return observeOnce(root, play);
    },
    { scope: ref, dependencies: [reduced] },
  );
}

export function Reveal({ children, as: Comp = "div", className, y = 12 }: Props) {
  const ref = React.useRef<HTMLElement>(null);
  useFirstView(ref, (root) => root, y, 0);
  return React.createElement(Comp, { ref, className, "data-reveal": "" }, children);
}

/** Children enter one after another, 60 ms apart, on first view only. */
export function StaggerGroup({ children, as: Comp = "div", className, y = 12 }: Props) {
  const ref = React.useRef<HTMLElement>(null);
  useFirstView(ref, (root) => Array.from(root.children), y, STAGGER);
  return React.createElement(Comp, { ref, className, "data-stagger": "" }, children);
}
