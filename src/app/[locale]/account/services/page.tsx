import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { CategoryRows } from "@/modules/catalog/components/category-rows";
import { listPublicCategories } from "@/modules/catalog/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.services");
  return { title: t("title") };
}

/** All services in the panel (D-041): the same list as on the website, but each one leads straight to booking it (BME-07). */
export default async function AccountServicesPage({ params }: PageProps<"/[locale]/account/services">) {
  const customer = await customerPage();
  const locale = (await params).locale as Locale;
  const [t, categories] = await Promise.all([getTranslations("account.services"), listPublicCategories(customer)]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("lead")}
        actions={
          <Button asChild>
            <Link href="/build/event">{t("all")}</Link>
          </Button>
        }
      />
      <CategoryRows categories={categories} locale={locale} hrefOf={(c) => (c.illustrationKey === "catering" ? "/build/catering" : `/build/service/${c.slug}`)} />
    </>
  );
}