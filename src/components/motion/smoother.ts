import type Lenis from "lenis";

/** The soft scrolling of the public website while it runs; null on touch screens and in the panels. */
export const smoother: { lenis: Lenis | null } = { lenis: null };