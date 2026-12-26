import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { THEME_ILLUSTRATION_KEYS, ThemeIllustration } from "@/components/brand/illustrations";
import { PictureGrid } from "@/components/site/lightbox";
import { PageTop, Section, SectionTitle } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PictureNote } from "@/components/site/site-picture";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { listPublicCategories } from "@/modules/catalog/queries";
import { forLightbox } from "@/modules/gallery/present";
import { listPublicGallery } from "@/modules/gallery/queries";
import { listPublicThemes } from "@/modules/themes/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/themes/[slug]">): Promise<Metadata> {
  const { locale: lang, slug } = await params;
  const locale = lang as Locale;
  const theme = (await listPublicThemes(await siteContext())).find((x) => x.slug === slug);
  if (!theme) return {};
  return pageMetadata({ locale, path: `/themes/${slug}`, title: theme.name[locale], description: theme.story[locale].slice(0, 180) });
}

/** One theme (§14.8): its story, named colours, an idea for each part of the venue and what suits it. */
export default async function ThemePage({ params }: PageProps<"/[locale]/themes/[slug]">) {
  const { locale: lang, slug } = await params;
  const locale = lang as Locale;
  const ctx = await siteContext();
  const [t, themes, categories, gallery] = await Promise.all([getTranslations("site"), listPublicThemes(ctx), listPublicCategories(ctx), listPublicGallery(ctx, { theme: slug })]);
  const theme = themes.find((x) => x.slug === slug);
  if (!theme) notFound();
  const kind = THEME_ILLUSTRATION_KEYS.find((k) => k === slug);
  const suits = categories.filter((c) => theme.matchingCategories.includes(c.slug));
  return (
    <>
      <PageTop title={theme.name[locale]}>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href={{ pathname: "/build/event", query: { theme: slug } }}>{t("themes.use")}</Link>
          </Button>
          <Button asChild size="lg" variant="secondary">
            <Link href={{ pathname: "/quote", query: { theme: slug } }}>{t("themes.quote")}</Link>
          </Button>
        </div>
      </PageTop>
      <Section className="grid gap-10 py-10 lg:grid-cols-[5fr_7fr] lg:gap-16 lg:py-16">
        <div className="relative flex aspect-4/5 max-h-136 w-full items-center justify-center rounded-arch bg-ivory-deep text-forest">
          {kind ? <ThemeIllustration kind={kind} className="h-3/5 w-4/5" /> : null}
          <PictureNote className="top-auto bottom-4">{t("common.inspiration")}</PictureNote>
        </div>
        <div className="self-center">
          <p className="max-w-measure text-lead whitespace-pre-line">{theme.story[locale]}</p>
          {theme.palette.length > 0 ? (
            <>
              <h2 className="mt-10 font-display text-h3 text-forest">{t("themes.colours")}</h2>
              <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-4">
                {theme.palette.map((c) => (
                  <li key={c.hex} className="w-24">
                    <span className="block h-16 rounded-crisp border border-line" style={{ backgroundColor: c.hex }} aria-hidden="true" />
                    <span className="mt-2 block text-small">{c.name[locale]}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </Section>
      {theme.ideas.length > 0 ? (
        <div className="bg-ivory-deep">
          <Section labelledBy="ideas">
            <SectionTitle id="ideas">{t("themes.ideas")}</SectionTitle>
            <dl className="mt-8 grid gap-x-16 sm:grid-cols-2 lg:mt-12">
              {theme.ideas.map((idea) => (
                <div key={idea.area} className="grid gap-x-6 gap-y-1 border-t border-line py-5 lg:grid-cols-[8rem_1fr]">
                  <dt className="font-display text-h4 text-forest">{t(`themes.areas.${idea.area}`)}</dt>
                  <dd>{idea.text[locale]}</dd>
                </div>
              ))}
            </dl>
            <Link href={{ pathname: "/account/design-studio", query: { theme: slug } }} prefetch={false} className="mt-6 inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
              {t("themes.mix")}
            </Link>
          </Section>
        </div>
      ) : null}
      <Section className="flex flex-col gap-16 lg:gap-24">
        {gallery.length > 0 ? (
          <section aria-labelledby="pictures">
            <SectionTitle id="pictures">{t("themes.pictures")}</SectionTitle>
            <AreaMessages only={["site.gallery", "site.common"]}>
              <PictureGrid
                items={await forLightbox(gallery.slice(0, 6), locale)}
                sizes="(min-width: 1024px) 33vw, 50vw"
                className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4"
                itemClassName="aspect-4/3"
              />
            </AreaMessages>
          </section>
        ) : null}
        {suits.length > 0 ? (
          <section aria-labelledby="suits">
            <SectionTitle id="suits">{t("themes.services")}</SectionTitle>
            <ul className="mt-6 flex flex-wrap gap-x-10 gap-y-1 font-display text-h3 text-forest">
              {suits.map((c) => (
                <li key={c.id}>
                  <Link href={`/services/${c.slug}`} className="inline-flex min-h-11 items-center underline-offset-8 hover:underline">
                    {c.name[locale]}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <nav aria-labelledby="others">
          <h2 id="others" className="font-medium text-charcoal-muted">
            {t("themes.others")}
          </h2>
          <ul className="mt-2 flex flex-wrap gap-x-8">
            {themes
              .filter((x) => x.slug !== slug)
              .map((x) => (
                <li key={x.id}>
                  <Link href={`/themes/${x.slug}`} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
                    {x.name[locale]}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      </Section>
    </>
  );
}
