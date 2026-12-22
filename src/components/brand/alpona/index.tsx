import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { cornerPaths, dividerMotif, meniscusPaths, rosettePaths } from "./geometry";
import { Ornament } from "./ornament";

/**
 * The alpona ornament set (DESIGN-SYSTEM §4.2). Ornament marks meaning (a transition, a featured
 * frame, an empty state, a confirmation); it is never wallpaper behind text and never on every card.
 * Every piece is decorative (aria-hidden) and drawn in currentColor: set the colour with a text class
 * (`text-gold-ink` on light surfaces, `text-gold` on forest).
 */

const rosette = rosettePaths();
const motif = dividerMotif();
const corner = cornerPaths();
const meniscus = meniscusPaths();

/** Round motif for empty states and loading. Size it with className (e.g. `size-24`). */
export function AlponaRosette({ className }: { className?: string }) {
  return <Ornament viewBox="0 0 120 120" lines={rosette.lines} dots={rosette.dots} className={cn("block", className)} />;
}

/** Horizontal separation inside one surface: hairlines either side of a small flower. */
export function AlponaDivider({ className }: { className?: string }) {
  return (
    <div className={cn("flex w-full items-center gap-0", className)} aria-hidden="true">
      <span className="h-px flex-1 bg-current opacity-60" />
      <Ornament viewBox="0 0 120 24" lines={motif.lines} dots={motif.dots} className="h-6 w-30 shrink-0" />
      <span className="h-px flex-1 bg-current opacity-60" />
    </div>
  );
}

export type CornerPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

const CORNER_TRANSFORM: Record<CornerPosition, string> = {
  "top-left": "",
  "top-right": "-scale-x-100",
  "bottom-left": "-scale-y-100",
  "bottom-right": "-scale-x-100 -scale-y-100",
};

/** Corner motif for featured image frames and print documents. */
export function AlponaCorner({ position = "top-left", className }: { position?: CornerPosition; className?: string }) {
  return (
    <Ornament viewBox="0 0 64 64" lines={corner.lines} dots={corner.dots} className={cn("block size-12", CORNER_TRANSFORM[position], className)} />
  );
}

/** Full frame for confirmation moments, menu cards and invitations. Children sit inside the frame. */
export function AlponaFrame({ children, className, ornamentClassName }: { children: ReactNode; className?: string; ornamentClassName?: string }) {
  const ornament = cn("pointer-events-none absolute", ornamentClassName);
  return (
    <div className={cn("relative p-8 sm:p-12", className)}>
      <div className={cn(ornament, "inset-3 rounded-crisp border border-current opacity-40")} aria-hidden="true" />
      <AlponaCorner position="top-left" className={cn(ornament, "top-0 left-0")} />
      <AlponaCorner position="top-right" className={cn(ornament, "top-0 right-0")} />
      <AlponaCorner position="bottom-left" className={cn(ornament, "bottom-0 left-0")} />
      <AlponaCorner position="bottom-right" className={cn(ornament, "right-0 bottom-0")} />
      <div className="relative">{children}</div>
    </div>
  );
}

const SURFACE_FILL = {
  forest: "var(--color-forest)",
  emerald: "var(--color-emerald)",
  ivory: "var(--color-ivory)",
  "ivory-deep": "var(--color-ivory-deep)",
  white: "var(--color-white)",
} as const;

export type SurfaceName = keyof typeof SURFACE_FILL;

/**
 * The brand's signature transition between surfaces (§1.1): a soft curved horizon with a fine gold
 * alpona line along it. Place it between two sections; `from` is the surface above, `to` below.
 */
export function MeniscusEdge({ from, to, className }: { from: SurfaceName; to: SurfaceName; className?: string }) {
  return (
    <div className={cn("relative h-12 w-full sm:h-16", className)} style={{ backgroundColor: SURFACE_FILL[from] }} aria-hidden="true">
      <svg viewBox="0 0 1200 64" preserveAspectRatio="none" className="absolute inset-0 size-full" focusable="false" xmlns="http://www.w3.org/2000/svg">
        <path d={meniscus.fill} fill={SURFACE_FILL[to]} />
        <path d={meniscus.line} fill="none" stroke="var(--color-gold)" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
        <path d={meniscus.dots} fill="none" stroke="var(--color-gold)" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

/** The gentle wave used by PourLine (viewBox 0 0 1000 40). */
export const POUR_PATH = "M2 22C120 8 220 34 340 22S560 8 680 21S880 34 998 18";

/**
 * The continuous gold line (§1.2). Static here; `PourLineDraw` in components/motion draws it on.
 * `pathLength=1` lets the motion helper animate it without measuring.
 */
export function PourLine({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1000 40" preserveAspectRatio="none" className={cn("block h-8 w-full", className)} aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
      <path d={POUR_PATH} pathLength={1} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" data-pour-line="" />
    </svg>
  );
}
