import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { THEME_ILLUSTRATION_KEYS } from "@/components/brand/illustrations";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import { StageStill } from "@/components/site/landing/stage-still";
import { PictureNote } from "@/components/site/site-picture";
import { EmptyState } from "@/components/ui/states";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { siteContext } from "@/modules/business/site";
import { listPublicThemes } from "@/modules/themes/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/themes">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.themes");
  return pageMetadata({ locale, path: "/themes", title: t("title"), description: t("description") });
}

/** The mandap drawn in the colours of a starting theme; a theme the owner added gets the plain one. */
const themeStill = (slug: string) => (THEME_ILLUSTRATION_KEYS.some((k) => k === slug) ? `theme-${slug}` : "mandap");

/** The theme collections (PUB-09): drawings labelled as inspiration, never as our own work. */
export default async function ThemesPage({ params }: PageProps<"/[locale]/themes">) {
  const locale = (await params).locale as Locale;
  const [t, themes] = await Promise.all([getTranslations("site"), listPublicThemes(await siteContext())]);
  return (
    <>
      <PageTop title={t("themes.title")} lead={t("themes.lead")} stage={themes.length > 0 ? <PageStage cast={["mandap"]} palettes={themes.map((x) => x.palette.map((c) => c.hex)).filter((p) => p.length > 0)} /> : undefined} />
      <Section className="py-10 lg:py-16">
        {themes.length === 0 ? <EmptyState title={t("gallery.empty")} /> : null}
        <ul className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:gap-y-20">
          {themes.map((theme, i) => {
            return (
              // The right column hangs lower, so the page reads as pairs and not as a grid of boxes.
              <li key={theme.id} className={cn(i % 2 === 1 && "sm:translate-y-12 lg:translate-y-20")}>
                <article className="rise group/theme relative">
                  <div className="relative flex aspect-4/3 items-center justify-center overflow-hidden rounded-panel bg-forest">
                    <StageStill name={themeStill(theme.slug)} sizes="(min-width: 640px) 45vw, 100vw" className="size-full p-3 transition-transform duration-(--dur-panel) ease-out group-hover/theme:scale-[1.04]" />
                    <PictureNote>{t("common.inspiration")}</PictureNote>
                  </div>
                  <Palette colours={theme.palette.map((c) => c.hex)} />
                  <h2 className="mt-4 font-display text-h3 text-forest">
                    <Link href={`/themes/${theme.slug}`} className="underline-offset-4 after:absolute after:inset-0 hover:underline">
                      {theme.name[locale]}
                    </Link>
                  </h2>
                  <p className="mt-2 line-clamp-3">{theme.story[locale]}</p>
                </article>
              </li>
            );
          })}
        </ul>
        <div className="h-0 sm:h-12 lg:h-20" aria-hidden="true" />
      </Section>
    </>
  );
}

/** The colours as one strip; their names are on the theme's own page. */
const Palette = ({ colours }: { colours: string[] }) => (
  <div className="mt-3 flex h-3 overflow-hidden rounded-crisp border border-line" aria-hidden="true">
    {colours.map((hex) => (
      <span key={hex} className="flex-1" style={{ backgroundColor: hex }} />
    ))}
  </div>
);
