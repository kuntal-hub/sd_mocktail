"use client";

import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger";
import { gsap } from "./gsap";
import { smoother } from "./smoother";

/**
 * ScrollTrigger, loaded only by public pages that scroll-animate (Phase 3). Registers the plugin
 * once and refreshes trigger positions after web fonts and images have loaded (MOT-10), because
 * both change the page height. Never call it when reduced motion is on (MOT-09).
 */
let loading: Promise<typeof ScrollTriggerType> | null = null;

export function loadScrollTrigger() {
  loading ??= import("gsap/ScrollTrigger").then(({ ScrollTrigger }) => {
    gsap.registerPlugin(ScrollTrigger);
    const refresh = () => ScrollTrigger.refresh();
    void document.fonts?.ready.then(refresh);
    if (document.readyState === "complete") refresh();
    else window.addEventListener("load", refresh, { once: true });
    return ScrollTrigger;
  });
  return loading;
}

/** Scrolls the page softly to `y`. The visitor's own scrolling always wins. */
export function glide(y: number, seconds = 1.1) {
  if (smoother.lenis) {
    smoother.lenis.scrollTo(y, { duration: seconds, easing: gsap.parseEase("power2.inOut") });
    return;
  }
  const at = { y: window.scrollY };
  const stop = () => {
    tween.kill();
    for (const name of ["touchstart", "wheel", "keydown"]) window.removeEventListener(name, stop);
  };
  const tween = gsap.to(at, { y, duration: seconds, ease: "power2.inOut", onUpdate: () => window.scrollTo(0, at.y), onComplete: stop });
  for (const name of ["touchstart", "wheel", "keydown"]) window.addEventListener(name, stop, { passive: true });
}
