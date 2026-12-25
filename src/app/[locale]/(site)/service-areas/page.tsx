import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";

export async function generateMetadata({ params }: PageProps<"/[locale]/service-areas">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.areas");
  return pageMetadata({ locale, path: "/service-areas", title: t("title"), description: t("description") });
}

/** The transport zones the owner chooses to show will be listed here (D-022); until then, how to ask. */
export default async function ServiceAreasPage() {
  const t = await getTranslations("site");
  return (
    <>
      <PageTop title={t("areas.title")} lead={t("areas.lead")} />
      <Section className="py-10 lg:py-16">
        <EmptyState
          title={t("areas.empty")}
          description={t("areas.emptyBody")}
          action={
            <Button asChild>
              <Link href="/quote">{t("nav.quote")}</Link>
            </Button>
          }
        />
      </Section>
    </>
  );
}
