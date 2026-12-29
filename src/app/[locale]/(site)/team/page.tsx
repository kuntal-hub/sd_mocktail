import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import { SitePicture } from "@/components/site/site-picture";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { getPublicBlock } from "@/modules/content/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/team">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.team");
  return pageMetadata({ locale, path: "/team", title: t("title"), description: t("description") });
}

/** People the owner added, who agreed to be shown (PUB-12). */
export default async function TeamPage({ params }: PageProps<"/[locale]/team">) {
  const locale = (await params).locale as Locale;
  const [t, team] = await Promise.all([getTranslations("site"), getPublicBlock(await siteContext(), "team")]);
  return (
    <>
      <PageTop title={t("team.title")} lead={t("team.lead")} stage={<PageStage cast={["hospitality-staff"]} />} />
      <Section className="py-10 lg:py-16">
        {team.items.length === 0 ? (
          <EmptyState
            title={t("team.empty")}
            description={t("team.emptyBody")}
            action={
              <Button asChild variant="secondary">
                <Link href="/contact">{t("nav.contact")}</Link>
              </Button>
            }
          />
        ) : (
          <ul className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
            {team.items.map((p) => (
              <li key={p.title.en}>
                {p.picture ? (
                  <SitePicture picture={p.picture} alt="" sizes="(min-width: 1024px) 25vw, 50vw" className="aspect-4/5 rounded-arch" imgClassName="size-full object-cover" />
                ) : null}
                <h2 className="mt-4 font-display text-h4 text-forest">{p.title[locale]}</h2>
                <p className="text-charcoal-muted">{p.text[locale]}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
