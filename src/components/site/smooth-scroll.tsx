"use client";

import * as React from "react";
import { smoother } from "@/components/motion/smoother";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";
import { usePathname } from "@/lib/i18n/navigation";

/**
 * Softer wheel scrolling on the public website only (MOT, D-004). Lenis is fetched when the browser
 * is idle, and only for a mouse or trackpad: touch screens already scroll well on their own. Off for
 * reduced motion.
 */
export function SmoothScroll() {
  const reduced = useReducedMotion();
  const pathname = usePathname();
  // A new page starts where the browser puts it: what is left of the last push must not carry on.
  React.useEffect(() => {
    smoother.lenis?.scrollTo(window.scrollY, { immediate: true, force: true });
  }, [pathname]);
  React.useEffect(() => {
    if (reduced || !window.matchMedia("(pointer: fine)").matches) return;
    let stop = () => {};
    let ended = false;
    const start = async () => {
      const [{ default: Lenis }, { gsap }] = await Promise.all([import("lenis"), import("@/components/motion/gsap")]);
      if (ended) return;
      const lenis = new Lenis({ lerp: 0.1, anchors: true });
      smoother.lenis = lenis;
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      stop = () => {
        gsap.ticker.remove(tick);
        smoother.lenis = null;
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
