import { getTranslations } from "next-intl/server";
import { ServiceIllustration } from "@/components/brand/illustrations";
import { Section, SectionTitle } from "@/components/site/section";
import { PictureNote, UrlPicture } from "@/components/site/site-picture";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import type { PublicCategory } from "@/modules/catalog/dto";

/**
 * What we do (LP-02): a typographic index of every kind of service. On a wide screen the line under the
 * pointer or the focus shows its picture beside the list; on a phone it is a list to swipe. One list
 * in the page, no JavaScript.
 */
export async function CategoryIndex({ categories, locale }: { categories: PublicCategory[]; locale: Locale }) {
  if (categories.length === 0) return null;
  const t = await getTranslations("site");
  return (
    <Section labelledBy="what-we-do" className="max-lg:pr-0">
      <SectionTitle id="what-we-do" lead={t("home.services.lead")}>
        {t("home.services.title")}
      </SectionTitle>
      <ul className="group/index relative mt-8 flex snap-x scroll-px-4 gap-4 overflow-x-auto pb-4 sm:scroll-px-6 lg:mt-12 lg:block lg:min-h-136 lg:overflow-visible lg:pb-0">
        {categories.map((c, i) => (
          <li key={c.id} className="group/line w-64 shrink-0 snap-start last:mr-4 lg:w-1/2 lg:border-b lg:border-line lg:first:border-t">
            <Link
              href={`/services/${c.slug}`}
              className="flex h-full flex-col rounded-panel border border-line bg-white p-5 lg:h-auto lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0"
            >
              <span className="order-2 mt-4 font-display text-h4 text-forest lg:order-none lg:mt-0 lg:py-2.5 lg:text-h3 lg:transition-transform lg:duration-(--dur-base) lg:ease-out lg:group-focus-within/line:translate-x-3 lg:group-hover/line:translate-x-3">
                {c.name[locale]}
              </span>
              <span
                className={
                  "order-1 contents lg:pointer-events-none lg:absolute lg:inset-y-0 lg:right-0 lg:left-[calc(50%+4rem)] lg:flex lg:flex-col lg:rounded-panel lg:bg-ivory-deep lg:p-8 lg:opacity-0 lg:transition-opacity lg:duration-(--dur-panel) lg:group-hover/line:z-2 lg:group-hover/line:opacity-100 lg:group-focus-within/line:z-1 lg:group-focus-within/line:opacity-100" +
                  (i === 0 ? " lg:opacity-100" : "")
                }
              >
                <CategoryArt category={c} note={t("common.illustration")} />
                {c.summary[locale] ? <span className="order-3 mt-1 text-charcoal-muted lg:mt-6 lg:max-w-md lg:text-lead lg:text-charcoal">{c.summary[locale]}</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Button asChild variant="secondary" className="mt-6 lg:mt-10">
        <Link href="/services">{t("home.services.all")}</Link>
      </Button>
    </Section>
  );
}

function CategoryArt({ category, note }: { category: PublicCategory; note: string }) {
  if (category.imageUrl) {
    return (
      <span className="order-1 block aspect-4/3 overflow-hidden rounded-crisp lg:aspect-auto lg:min-h-0 lg:flex-1">
        <UrlPicture src={category.imageUrl} className="size-full object-cover" />
      </span>
    );
  }
  if (!category.illustrationKey) return null;
  return (
    <span className="relative order-1 flex aspect-4/3 items-center justify-center rounded-crisp bg-ivory-deep text-forest lg:aspect-auto lg:min-h-0 lg:flex-1">
      <ServiceIllustration kind={category.illustrationKey} className="h-full max-h-80 w-4/5" />
      <PictureNote className="lg:top-0 lg:left-0">{note}</PictureNote>
    </span>
  );
}
