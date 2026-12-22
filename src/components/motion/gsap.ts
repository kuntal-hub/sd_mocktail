"use client";

import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";

/**
 * GSAP set-up shared by every motion helper (DESIGN-SYSTEM §5.1). Importing this module registers
 * useGSAP and the two brand eases once. GSAP only ever runs inside useGSAP (client, after render).
 * ScrollTrigger is not registered here, so panel pages never load it; see `scroll.ts` (Phase 3).
 */
gsap.registerPlugin(useGSAP, CustomEase);

/** Durations in seconds, matching the CSS tokens in globals.css. */
export const DUR = { fast: 0.12, base: 0.18, panel: 0.24, page: 0.22, draw: 0.9 } as const;
export const STAGGER = 0.06;

// cubic-bezier(.22,1,.36,1) and cubic-bezier(.65,0,.35,1) as GSAP eases.
CustomEase.create("sd-out", "M0,0 C0.22,1 0.36,1 1,1");
CustomEase.create("sd-pour", "M0,0 C0.65,0 0.35,1 1,1");
export const EASE = { out: "sd-out", pour: "sd-pour" } as const;

gsap.defaults({ ease: EASE.out, duration: DUR.base });

export { gsap, useGSAP };
