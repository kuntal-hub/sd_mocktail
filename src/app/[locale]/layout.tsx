import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { AppProviders } from "@/components/providers";
import { fontVariables } from "@/lib/fonts";
import { isLocale, locales } from "@/lib/i18n/routing";
import "../globals.css";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "common" });
  return {
    // Absolute links for share images. Read at build time for prerendered pages, so set APP_URL when building.
    metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
    title: { default: t("brand.name"), template: `%s | ${t("brand.shortName")}` },
    description: t("brand.tagline"),
  };
}

/** Root layout for every page under /en and /bn (public, auth, customer, vendor, builders). */
export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} dir="ltr" className={fontVariables}>
      <body>
        {/* Each area adds the texts its own client components need (AreaMessages). */}
        <AreaMessages only={[]}>
          <AppProviders>{children}</AppProviders>
        </AreaMessages>
      </body>
    </html>
  );
}
