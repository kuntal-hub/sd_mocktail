import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import type { Locale } from "@/lib/i18n/routing";
import { PackageFinder } from "@/modules/packages/components/package-finder";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("site.packages");
  return { title: t("title") };
}

/** The packages in the panel (D-041): the same list as on the website. */
export default async function AccountPackagesPage({ params, searchParams }: PageProps<"/[locale]/account/packages">) {
  const customer = await customerPage();
  const locale = (await params).locale as Locale;
  const [query, t] = await Promise.all([searchParams, getTranslations("site.packages")]);
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <PackageFinder ctx={customer} query={query} locale={locale} path="/account/packages" />
    </>
  );
}