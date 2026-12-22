import { cn } from "@/lib/utils";
import { EVENT_TYPE_ILLUSTRATIONS, type EventTypeKey } from "./event-types";

export { EVENT_TYPE_KEYS, type EventTypeKey } from "./event-types";

/**
 * Line illustration for an event type (first set; the service, dish and theme sets follow in
 * Phases 3 and 4, see README.md). Lines take the text colour; the accent uses `--illustration-accent`
 * (gold-ink on light, gold on dark surfaces). Pass `label` when it stands in for a photo, so screen
 * readers hear what it shows; the visible "Illustration" caption is the caller's job (AST-10).
 */
export function EventTypeIllustration({ kind, label, className }: { kind: EventTypeKey; label?: string; className?: string }) {
  const art = EVENT_TYPE_ILLUSTRATIONS[kind];
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <svg viewBox="0 0 160 120" className={cn("block", className)} focusable="false" xmlns="http://www.w3.org/2000/svg" {...a11y}>
      <path d={art.ink} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path
        d={art.accent}
        fill="none"
        stroke="var(--illustration-accent, var(--color-gold-ink))"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={dotsOnly(art.accent)}
        fill="none"
        stroke="var(--illustration-accent, var(--color-gold-ink))"
        strokeWidth={3.5}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Zero-length segments ("Mx yl0 0") are dots; draw them again thicker so they read as beads. */
function dotsOnly(d: string): string {
  return (d.match(/M[\d.\s-]+l0 0/g) ?? []).join("");
}
