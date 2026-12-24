import { getLocale } from "next-intl/server";
import { connection } from "next/server";
import type * as React from "react";
import { BrandMark, DEFAULT_LOGO } from "@/components/brand/logo/brand-mark";
import type { Surface } from "@/components/brand/logo/marks";
import { brandName, getSiteBrand } from "../queries";

interface SiteBrandProps {
  surface: Surface;
  size: number;
  /** the name built into the site, used until the database has answered, or if it cannot */
  fallbackName: string;
  nameClassName?: string;
}

/**
 * Logo and name on pages that are prepared in advance, such as sign-in (LOGO-07). Put it in
 * <Suspense> with <SiteBrandFallback> so the page itself does not wait for the database.
 */
export async function SiteBrand(props: SiteBrandProps) {
  await connection();
  const [brand, locale] = await Promise.all([getSiteBrand(), getLocale()]);
  return (
    <Both
      {...props}
      mark={<BrandMark logo={brand?.logo ?? DEFAULT_LOGO} surface={props.surface} size={props.size} className="shrink-0" />}
      name={brand ? brandName(brand, locale === "bn" ? "bn" : "en") : props.fallbackName}
    />
  );
}

export function SiteBrandFallback(props: SiteBrandProps) {
  return (
    <Both
      {...props}
      mark={<BrandMark logo={DEFAULT_LOGO} surface={props.surface} size={props.size} className="shrink-0" />}
      name={props.fallbackName}
    />
  );
}

function Both({ mark, name, nameClassName }: { mark: React.ReactNode; name: string; nameClassName?: string }) {
  return (
    <>
      {mark}
      <span className={nameClassName}>{name}</span>
    </>
  );
}
