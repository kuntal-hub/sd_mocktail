"use client";

import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger";
import { gsap } from "./gsap";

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
