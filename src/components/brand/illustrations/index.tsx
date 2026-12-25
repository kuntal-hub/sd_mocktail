import type { ServiceKey } from "@/core/service-types";
import { cn } from "@/lib/utils";
import type { DishCategoryKey } from "@/modules/food/constants";
import { DISH_ILLUSTRATIONS } from "./dishes";
import { EVENT_TYPE_ILLUSTRATIONS, type EventTypeKey, type Illustration } from "./event-types";
import { SERVICE_ILLUSTRATIONS } from "./services";
import { THEME_ILLUSTRATIONS, type ThemeIllustrationKey } from "./themes";

export { EVENT_TYPE_KEYS, type EventTypeKey } from "./event-types";
export { THEME_ILLUSTRATION_KEYS, type ThemeIllustrationKey } from "./themes";

interface Props {
  /** Say what it shows when it stands in for a photo; without it the drawing is decorative. */
  label?: string;
  className?: string;
}

/**
 * Line illustrations (README.md). Lines take the text colour; the accent uses `--illustration-accent`
 * (gold-ink on light, gold on dark surfaces). The visible "Illustration" or "Inspiration" caption is
 * the caller's job (AST-10).
 */
function LineArt({ art, label, className }: Props & { art: Illustration }) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  const accent = "var(--illustration-accent, var(--color-gold-ink))";
  const line = { fill: "none", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round", vectorEffect: "non-scaling-stroke" } as const;
  return (
    <svg viewBox="0 0 160 120" className={cn("block", className)} focusable="false" xmlns="http://www.w3.org/2000/svg" {...a11y}>
      <path d={art.ink} stroke="currentColor" {...line} />
      <path d={art.accent} stroke={accent} {...line} />
      <path d={dotsOnly(art.accent)} stroke={accent} {...line} strokeWidth={3.5} />
    </svg>
  );
}

export const EventTypeIllustration = ({ kind, ...props }: Props & { kind: EventTypeKey }) => <LineArt art={EVENT_TYPE_ILLUSTRATIONS[kind]} {...props} />;
export const ServiceIllustration = ({ kind, ...props }: Props & { kind: ServiceKey }) => <LineArt art={SERVICE_ILLUSTRATIONS[kind]} {...props} />;
export const ThemeIllustration = ({ kind, ...props }: Props & { kind: ThemeIllustrationKey }) => <LineArt art={THEME_ILLUSTRATIONS[kind]} {...props} />;
export const DishIllustration = ({ kind, ...props }: Props & { kind: DishCategoryKey }) => <LineArt art={DISH_ILLUSTRATIONS[kind]} {...props} />;

/** Zero-length segments ("Mx yl0 0") are dots; draw them again thicker so they read as beads. */
function dotsOnly(d: string): string {
  return (d.match(/M[\d.\s-]+l0 0/g) ?? []).join("");
}
