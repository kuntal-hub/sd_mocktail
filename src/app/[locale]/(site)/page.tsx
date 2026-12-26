import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { MeniscusEdge } from "@/components/brand/alpona";
import { PourLineDraw } from "@/components/motion/pour-line-draw";
import { CategoryIndex } from "@/components/site/landing/category-index";
import { Celebrations } from "@/components/site/landing/celebrations";
import { HeroGlass } from "@/components/site/landing/hero-glass";
import { Plate } from "@/components/site/landing/plate";
import { PictureGrid } from "@/components/site/lightbox";
import { PackageRow } from "@/components/site/package-row";
import { ReviewQuote } from "@/components/site/review-quote";
import { Section, SectionTitle, WRAP } from "@/components/site/section";
import { JsonLd, pageMetadata } from "@/components/site/seo";
import { ServiceCard } from "@/components/site/service-card";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { getSiteProfile, siteContext } from "@/modules/business/site";
import { localBusiness } from "@/modules/business/local-business";
import { listEventTypes, listPublicCategories, listPublicServices } from "@/modules/catalog/queries";
import { getPublicBlock } from "@/modules/content/queries";
import { PLATE_DISHES } from "@/modules/enquiries/plate";
import { listPublicDishes } from "@/modules/food/queries";
import { forLightbox } from "@/modules/gallery/present";
import { listPublicGallery } from "@/modules/gallery/queries";
import { plateConfig, usualType } from "@/modules/menus/plate-price";
import { listPublicPackages } from "@/modules/packages/queries";
import { getPublicPricingConfig } from "@/modules/pricing/queries";
import { listPublicReviews } from "@/modules/reviews/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.home");
  const { name } = await getSiteProfile(await siteContext());
  return { ...pageMetadata({ locale, path: "", title: "", description: t("description") }), title: { absolute: `${name[locale]}: ${t("title")}` } };
}

const STEPS = ["plan", "customise", "quotation", "advance", "celebrate"] as const;

/** The landing page (LP-01 to LP-13). A section with nothing true to show is left out. */
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = (await params).locale as Locale;
  const ctx = await siteContext();
  const [t, typeNames, profile, hero, why, categories, popular, eventTypes, gallery, reviews, catalogue, prices, packages] = await Promise.all([
    getTranslations("site"),
    getTranslations("pricing.cateringTypes"),
    getSiteProfile(ctx),
    getPublicBlock(ctx, "hero"),
    getPublicBlock(ctx, "why"),
    listPublicCategories(ctx),
    listPublicServices(ctx, { popular: true }),
    listEventTypes(ctx),
    listPublicGallery(ctx),
    listPublicReviews(ctx),
    listPublicDishes(ctx),
    getPublicPricingConfig(ctx),
    listPublicPackages(ctx),
  ]);
  const onPlate = PLATE_DISHES.flatMap(({ key, slug, group }) => {
    const dish = catalogue.dishes.find((d) => d.slug === slug);
    return dish ? [{ key, slug, group, id: dish.id, name: dish.name[locale] }] : [];
  });
  const featured = packages.filter((p) => p.featured).slice(0, 3);
  const art = (slug: string) => categories.find((c) => c.slug === slug)?.illustrationKey ?? null;
  const pictures = [...gallery].sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, 5);
  const quotes = reviews.items.slice(0, 3);
  return (
    <>
      <JsonLd data={localBusiness(profile, locale)} />

      <section className="surface-forest overflow-x-clip">
        <div className={cn(WRAP, "grid gap-6 pt-10 lg:min-h-[min(46rem,calc(100svh-8.5rem))] lg:grid-cols-[6fr_5fr] lg:items-center lg:gap-10 lg:pt-6")}>
          <div className="lg:py-10">
            <h1 className="font-display text-hero text-balance">{hero.heading[locale] || t("home.hero.title")}</h1>
            <p className="mt-6 max-w-lg text-lead text-ivory/85">{hero.text[locale] || t("home.hero.lead")}</p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Button asChild size="lg">
                <Link href="/quote">{t("nav.quote")}</Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="/services">{t("home.hero.second")}</Link>
              </Button>
            </div>
          </div>
          <HeroGlass className="mx-auto aspect-4/5 w-full max-w-88 lg:max-w-none lg:self-stretch">
            <picture>
              <source type="image/avif" srcSet="/hero/glass-480.avif 480w, /hero/glass-960.avif 960w" sizes="(min-width: 1024px) 34rem, 22rem" />
              <img
                src="/hero/glass-960.webp"
                alt={t("home.hero.still")}
                width={960}
                height={1200}
                decoding="async"
                fetchPriority="high"
                className="size-full object-contain"
              />
            </picture>
          </HeroGlass>
        </div>
      </section>
      <MeniscusEdge from="forest" to="ivory" />

      <CategoryIndex categories={categories} locale={locale} />

      {popular.length > 0 ? (
        <Section labelledBy="popular" className="pt-0 lg:pt-0">
          <SectionTitle id="popular">{t("home.popular.title")}</SectionTitle>
          <div className="mt-8 grid gap-8 lg:mt-12 lg:grid-cols-[7fr_5fr] lg:grid-rows-2 lg:gap-x-12">
            {popular.slice(0, 3).map((s, i) => (
              <div key={s.id} className={cn(i === 0 && "lg:row-span-2")}>
                <ServiceCard service={s} art={art(s.category.slug)} note={i === 0 ? t("common.illustration") : undefined} locale={locale} large={i === 0} />
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {onPlate.length > 0 ? (
        <div className="bg-ivory-deep">
          <Section labelledBy="plate">
            <SectionTitle id="plate" lead={t("home.plate.lead")}>
              {t("home.plate.title")}
            </SectionTitle>
            <AreaMessages only={["site.home.plate"]}>
              <Plate dishes={onPlate} config={plateConfig(prices, onPlate.map((d) => d.id))} typeName={typeNames(usualType(prices))} />
            </AreaMessages>
          </Section>
        </div>
      ) : null}

      {featured.length > 0 ? (
        <Section labelledBy="packages">
          <SectionTitle id="packages" lead={t("home.packages.lead")}>
            {t("home.packages.title")}
          </SectionTitle>
          <ul className="mt-6 divide-y divide-line border-b border-line lg:mt-8">
            {featured.map((p) => (
              <li key={p.id}>
                <PackageRow pkg={p} locale={locale} level={3} />
              </li>
            ))}
          </ul>
          <Button asChild variant="secondary" className="mt-8">
            <Link href="/packages">{t("packages.back")}</Link>
          </Button>
        </Section>
      ) : null}

      <Celebrations eventTypes={eventTypes} gallery={gallery} locale={locale} />

      {pictures.length > 0 ? (
        <Section labelledBy="pictures">
          <SectionTitle id="pictures">{pictures.some((p) => p.sample) ? t("home.gallery.sampleTitle") : t("home.gallery.title")}</SectionTitle>
          <AreaMessages only={["site.gallery", "site.common"]}>
            <PictureGrid
              items={await forLightbox(pictures, locale)}
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="mt-8 grid grid-cols-2 gap-3 lg:mt-12 lg:auto-rows-[15rem] lg:grid-cols-4 lg:gap-4"
              firstClassName="col-span-2 aspect-4/3 lg:row-span-2 lg:aspect-auto"
              itemClassName="aspect-square lg:aspect-auto"
            />
          </AreaMessages>
          <Button asChild variant="secondary" className="mt-6 lg:mt-8">
            <Link href="/gallery">{t("home.gallery.all")}</Link>
          </Button>
        </Section>
      ) : null}

      {why.items.length > 0 ? (
        <Section labelledBy="why" className="grid gap-8 lg:grid-cols-[4fr_8fr] lg:gap-16">
          <SectionTitle id="why">{t("home.why.title")}</SectionTitle>
          <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {why.items.map((i) => (
              <div key={i.title.en}>
                <dt className="font-display text-h4 text-forest">{i.title[locale]}</dt>
                <dd className="mt-2 whitespace-pre-line">{i.text[locale]}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ) : null}

      <Section labelledBy="process">
        <SectionTitle id="process">{t("home.process.title")}</SectionTitle>
        <div className="relative mt-10 lg:mt-14">
          <PourLineDraw className="hidden text-gold-ink lg:block" />
          <ol className="grid gap-8 max-lg:border-l max-lg:border-gold max-lg:pl-6 lg:grid-cols-5 lg:gap-8 lg:pt-4">
            {STEPS.map((step, i) => (
              <li key={step}>
                <p className="font-display text-h3 text-gold-ink" aria-hidden="true">
                  {i + 1}
                </p>
                <h3 className="font-display text-h4 text-forest">{t(`home.process.steps.${step}.title`)}</h3>
                <p className="mt-1 text-charcoal-muted">{t(`home.process.steps.${step}.text`)}</p>
              </li>
            ))}
          </ol>
        </div>
        <Button asChild variant="secondary" className="mt-10">
          <Link href="/build/event">{t("common.planEvent")}</Link>
        </Button>
      </Section>

      {quotes.length > 0 ? (
        <Section labelledBy="reviews" className="pt-0 lg:pt-0">
          <SectionTitle id="reviews">{t("home.reviews.title")}</SectionTitle>
          <div className="mt-8 grid gap-10 lg:mt-12 lg:grid-cols-[7fr_5fr] lg:gap-16">
            <ReviewQuote review={quotes[0]!} locale={locale} large />
            <div className="flex flex-col gap-10">
              {quotes.slice(1).map((r) => (
                <ReviewQuote key={r.id} review={r} locale={locale} />
              ))}
            </div>
          </div>
          <Button asChild variant="secondary" className="mt-8">
            <Link href="/reviews">{t("home.reviews.all")}</Link>
          </Button>
        </Section>
      ) : null}
    </>
  );
}
