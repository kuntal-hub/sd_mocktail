import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { PackageFinder } from "@/modules/packages/components/package-finder";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/packages">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.packages");
  return pageMetadata({ locale, path: "/packages", title: t("title"), description: t("description") });
}

export default async function PackagesPage({ params, searchParams }: PageProps<"/[locale]/packages">) {
  const locale = (await params).locale as Locale;
  const [query, ctx, t] = await Promise.all([searchParams, siteContext(), getTranslations("site.packages")]);
  return (
    <>
      <PageTop title={t("title")} lead={t("lead")} stage={<PageStage cast={["custom", "catering", "decoration"]} />} />
      <Section className="py-10 lg:py-14">
        <PackageFinder ctx={ctx} query={query} locale={locale} path="/packages" />
      </Section>
    </>
  );
}