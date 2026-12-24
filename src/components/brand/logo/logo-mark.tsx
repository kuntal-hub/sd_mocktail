import { DEFAULT_LOGO_OPTION } from "@/config/brand";
import { cn } from "@/lib/utils";
import { type LogoOption, logoColors, markLayout, type Surface } from "./marks";
import { SvgParts } from "./svg-parts";

export interface LogoMarkProps {
  option?: LogoOption;
  /** light: forest + gold-ink (on ivory or white); dark: ivory + gold (on forest or emerald) */
  surface?: Surface;
  /** one colour: uses currentColor, so it follows the text colour */
  mono?: boolean;
  /** accessible name; omit when the business name is already next to the mark */
  label?: string;
  /** square size in px; otherwise size it with className */
  size?: number;
  className?: string;
}

/** The mark only (LOGO-03). Small: no wordmark data is included. */
export function LogoMark({ option = DEFAULT_LOGO_OPTION, surface = "light", mono = false, label, size, className }: LogoMarkProps) {
  const layout = markLayout(option, logoColors(surface, mono, mono ? "currentColor" : undefined));
  return (
    <SvgParts
      layout={layout}
      label={label}
      className={cn("block aspect-square", className)}
      style={size ? { width: size, height: size } : undefined}
    />
  );
}
