import type { Metadata } from "next";
import { type Locale, locales } from "@/lib/i18n/routing";

/**
 * Title, description and language links of a public page (PUB-19, PUB-21). `path` has no language:
 * "/services". The share image comes from [locale]/opengraph-image unless the page has its own.
 */
export function pageMetadata({
  locale,
  path,
  title,
  description,
  image,
}: {
  locale: Locale;
  path: string;
  title: string;
  description: string;
  image?: { url: string; width?: number; height?: number } | null;
}): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: `/${locale}${path}`,
      languages: { ...Object.fromEntries(locales.map((l) => [l, `/${l}${path}`])), "x-default": `/en${path}` },
    },
    ...(image ? { openGraph: { images: [image] } } : {}),
  };
}

/** Facts for search engines. Only what the page itself says. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");
  return <script type="application/ld+json">{json}</script>;
}
