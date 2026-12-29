import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTop, Section, SectionTitle } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { listPublicZones } from "@/modules/pricing/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/service-areas">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.areas");
  return pageMetadata({ locale, path: "/service-areas", title: t("title"), description: t("description") });
}

/** The transport zones the owner chooses to show (PUB-12, D-022), and how to ask about any other place. No travel prices. */
export default async function ServiceAreasPage({ params }: PageProps<"/[locale]/service-areas">) {
  const locale = (await params).locale as Locale;
  const [t, zones] = await Promise.all([getTranslations("site"), listPublicZones(await siteContext())]);
  return (
    <>
      <PageTop title={t("areas.title")} lead={t("areas.lead")} stage={<PageStage cast={["places"]} />} />
      {zones.length > 0 ? (
        <Section className="py-10 lg:py-16">
          <ul className="border-t border-line">
            {zones.map((zone) => (
              <li key={zone.id} className="grid gap-x-16 gap-y-2 border-b border-line py-6 lg:grid-cols-[4fr_8fr] lg:py-8">
                <h2 className="font-display text-h3 text-forest">{zone.name[locale]}</h2>
                <div className="max-w-measure">
                  {zone.localities.length > 0 ? <p>{zone.localities.map((l) => l[locale]).join(", ")}</p> : null}
                  {zone.pinCodes.length > 0 ? <p className="mt-2 text-charcoal-muted">{t("areas.pins", { pins: zone.pinCodes.join(", ") })}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <Section labelledBy="ask" className={zones.length > 0 ? "pt-0 lg:pt-0" : "py-10 lg:py-16"}>
        <SectionTitle id="ask" lead={t("areas.emptyBody")}>
          {t("areas.empty")}
        </SectionTitle>
        <Button asChild size="lg" className="mt-6">
          <Link href="/quote">{t("nav.quote")}</Link>
        </Button>
      </Section>
    </>
  );
}
