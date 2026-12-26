import type { MetadataRoute } from "next";
import { locales } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { listPublicCategories, listPublicServices } from "@/modules/catalog/queries";
import { getSiteNav } from "@/modules/content/site-nav";
import { SITE_PATHS } from "@/modules/content/site-paths";
import { listPublicPackages } from "@/modules/packages/queries";
import { listPublicThemes } from "@/modules/themes/queries";

/** Every public page that has something to show, in both languages (PUB-19). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.APP_URL || "http://localhost:3000";
  const ctx = await siteContext();
  const [nav, categories, services, themes, packages] = await Promise.all([
    getSiteNav(ctx),
    listPublicCategories(ctx),
    listPublicServices(ctx),
    listPublicThemes(ctx),
    listPublicPackages(ctx),
  ]);
  const paths = [
    "",
    "/quote",
    ...nav.map((key) => SITE_PATHS[key]),
    ...categories.map((c) => `/services/${c.slug}`),
    ...services.map((s) => `/services/${s.category.slug}/${s.slug}`),
    ...themes.map((x) => `/themes/${x.slug}`),
    ...packages.map((x) => `/packages/${x.slug}`),
    "/terms",
    "/privacy",
    "/cancellation-refund",
  ];
  return paths.flatMap((path) =>
    locales.map((locale) => ({
      url: `${base}/${locale}${path}`,
      alternates: { languages: Object.fromEntries(locales.map((l) => [l, `${base}/${l}${path}`])) },
    })),
  );
}
