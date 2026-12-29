import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { StaggerGroup } from "@/components/motion/reveal";
import { PageTop, Section, SectionTitle } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import { StageStill } from "@/components/site/landing/stage-still";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { listPublicCategories } from "@/modules/catalog/queries";
import { getPublicBlock } from "@/modules/content/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/about">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.about");
  return pageMetadata({ locale, path: "/about", title: t("title"), description: t("description") });
}

/** The owner's story, values and reasons (PUB-02). Until they are written, only what is certainly true. */
export default async function AboutPage({ params }: PageProps<"/[locale]/about">) {
  const locale = (await params).locale as Locale;
  const ctx = await siteContext();
  const [t, about, why, team, categories] = await Promise.all([
    getTranslations("site"),
    getPublicBlock(ctx, "about"),
    getPublicBlock(ctx, "why"),
    getPublicBlock(ctx, "team"),
    listPublicCategories(ctx),
  ]);
  const lists = [
    { id: "values", title: t("about.values"), items: about.items },
    { id: "why", title: t("home.why.title"), items: why.items },
  ].filter((l) => l.items.length > 0);
  return (
    <>
      <PageTop title={t("about.title")} lead={t("about.lead")} stage={<PageStage cast={["mandap", "catering", "photography-videography"]} />} />
      <Section labelledBy="story" className="grid gap-6 lg:grid-cols-[4fr_8fr] lg:gap-16">
        <SectionTitle id="story">{t("about.story")}</SectionTitle>
        <p className="max-w-measure text-lead whitespace-pre-line">{about.text[locale] || t("about.empty")}</p>
      </Section>
      {lists.map((l) => (
        <Section key={l.id} labelledBy={l.id} className="grid gap-8 pt-0 lg:grid-cols-[4fr_8fr] lg:gap-16 lg:pt-0">
          <SectionTitle id={l.id}>{l.title}</SectionTitle>
          <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {l.items.map((i) => (
              <div key={i.title.en}>
                <dt className="font-display text-h4 text-forest">{i.title[locale]}</dt>
                <dd className="mt-2 whitespace-pre-line">{i.text[locale]}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ))}
      <div className="bg-ivory-deep">
        <Section labelledBy="work">
          <SectionTitle id="work">{t("about.workTitle")}</SectionTitle>
          <StaggerGroup as="ul" className="mt-8 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-6 lg:mt-12 lg:grid-cols-6 lg:gap-y-10">
            {categories.map((c) => (
              <li key={c.id} className="group/work relative text-center">
                <span className="block overflow-hidden rounded-arch bg-forest p-2 sm:p-3">
                  <StageStill name={c.illustrationKey ?? "custom"} sizes="(min-width: 1024px) 12rem, 30vw" className="aspect-square w-full transition-transform duration-(--dur-panel) ease-out group-hover/work:scale-[1.06]" />
                </span>
                <Link href={`/services/${c.slug}`} className="mt-3 inline-block font-medium text-forest underline-offset-4 after:absolute after:inset-0 group-hover/work:underline">
                  {c.name[locale]}
                </Link>
              </li>
            ))}
          </StaggerGroup>
        </Section>
      </div>
      {team.items.length > 0 ? (
        <Section labelledBy="team">
          <SectionTitle id="team">{t("about.team")}</SectionTitle>
          <p className="mt-4 text-lead">{team.items.map((p) => p.title[locale]).join(", ")}</p>
          <Button asChild variant="secondary" className="mt-6">
            <Link href="/team">{t("about.teamLink")}</Link>
          </Button>
        </Section>
      ) : null}
    </>
  );
}
