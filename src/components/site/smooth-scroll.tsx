"use client";

import * as React from "react";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";

/**
 * Softer wheel scrolling on the public website only (MOT, D-004). Lenis is fetched when the browser
 * is idle, and only for a mouse or trackpad: touch screens already scroll well on their own. Off for
 * reduced motion.
 */
export function SmoothScroll() {
  const reduced = useReducedMotion();
  React.useEffect(() => {
    if (reduced || !window.matchMedia("(pointer: fine)").matches) return;
    let stop = () => {};
    let ended = false;
    const start = async () => {
      const [{ default: Lenis }, { gsap }] = await Promise.all([import("lenis"), import("@/components/motion/gsap")]);
      if (ended) return;
      const lenis = new Lenis({ lerp: 0.14, anchors: true });
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      stop = () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    };
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 600));
    idle(() => void start());
    return () => {
      ended = true;
      stop();
    };
  }, [reduced]);
  return null;
}
