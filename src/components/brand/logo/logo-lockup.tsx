import { DEFAULT_LOGO_OPTION } from "@/config/brand";
import { cn } from "@/lib/utils";
import { lockupLayout } from "./lockup";
import { type LogoOption, logoColors, type Surface } from "./marks";
import { SvgParts } from "./svg-parts";

export interface LogoLockupProps {
  option?: LogoOption;
  surface?: Surface;
  mono?: boolean;
  /** accessible name, normally the business name in the page language */
  label: string;
  className?: string;
}

/**
 * Full lockup: mark + English + Bengali wordmarks as outlines (LOGO-02). The outlines are ~46 KB of
 * markup, so use it where the full name matters (brand preview, footer, print), not in every header.
 */
export function LogoLockup({ option = DEFAULT_LOGO_OPTION, surface = "light", mono = false, label, className }: LogoLockupProps) {
  const layout = lockupLayout(option, logoColors(surface, mono, mono ? "currentColor" : undefined));
  return <SvgParts layout={layout} label={label} className={cn("block h-auto", className)} />;
}
