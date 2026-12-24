import Image from "next/image";
import { DEFAULT_LOGO_OPTION } from "@/config/brand";
import { cn } from "@/lib/utils";
import { LogoMark } from "./logo-mark";
import type { LogoOption, Surface } from "./marks";

/** The logo in use (LOGO-07): one of the three drawn options, or the owner's own picture. */
export interface BrandLogo {
  option: LogoOption;
  imageUrl: string | null;
}
export const DEFAULT_LOGO: BrandLogo = { option: DEFAULT_LOGO_OPTION, imageUrl: null };

/** Decorative: the business name always stands next to it. An own picture gets a white tile, because
 * its colours are unknown and it must stay visible on forest green. */
export function BrandMark({
  logo,
  surface,
  size,
  className,
}: {
  logo: BrandLogo;
  surface: Surface;
  size: number;
  className?: string;
}) {
  if (!logo.imageUrl) return <LogoMark option={logo.option} surface={surface} label="" size={size} className={className} />;
  return (
    <Image
      src={logo.imageUrl}
      alt=""
      width={size}
      height={size}
      unoptimized
      className={cn("rounded-crisp bg-white object-contain p-0.5", className)}
      style={{ width: size, height: size }}
    />
  );
}
