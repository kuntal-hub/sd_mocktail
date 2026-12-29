import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { MeniscusEdge } from "@/components/brand/alpona";
import { BookingSteps } from "@/components/site/landing/booking-steps";
import { DaysStreet } from "@/components/site/landing/days-street";
import { Plate } from "@/components/site/landing/plate";
import { StageStill } from "@/components/site/landing/stage-still";
import { StageStory } from "@/components/site/landing/stage-story";
import { STEP_KEYS } from "@/components/site/landing/step-keys";
import { PictureGrid } from "@/components/site/lightbox";
import { PackageRow } from "@/components/site/package-row";
import { ReviewQuote } from "@/components/site/review-quote";
import { Section, SectionTitle } from "@/components/site/section";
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
  // Only pictures of real events: a drawn sample says nothing here that the 3D stage does not say better.
  const real = gallery.filter((g) => !g.sample);
  const pictures = [...real].sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, 5);
  const quotes = reviews.items.slice(0, 3);
  return (
    <>
      <JsonLd data={localBusiness(profile, locale)} />

      <StageStory
        title={hero.heading[locale] || t("home.hero.title")}
        lead={hero.text[locale] || t("home.hero.lead")}
        actions={
          <>
            <Button asChild size="lg">
              <Link href="/quote">{t("nav.quote")}</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/services">{t("home.hero.second")}</Link>
            </Button>
          </>
        }
        services={categories.map((c) => ({ id: c.id, slug: c.slug, art: c.illustrationKey, name: c.name[locale], summary: c.summary[locale] }))}
        texts={{ still: t("home.stage.still"), hint: t("home.stage.hint"), what: t("home.services.title"), whatLead: t("home.services.lead"), all: t("home.services.all") }}
      />
      <MeniscusEdge from="forest" to="ivory" />
      {popular.length > 0 ? (
        <Section labelledBy="popular" className="pt-0 lg:pt-0">
          <SectionTitle id="popular">{t("home.popular.title")}</SectionTitle>
          <div className="mt-8 grid gap-8 lg:mt-12 lg:grid-cols-[7fr_5fr] lg:grid-rows-2 lg:gap-x-12">
            {popular.slice(0, 3).map((s, i) => (
              <div key={s.id} className={cn(i === 0 && "lg:row-span-2")}>
                <ServiceCard service={s} art={art(s.category.slug)} still={<StageStill name={art(s.category.slug) ?? "custom"} sizes="(min-width: 1024px) 50vw, 100vw" className="absolute inset-0 m-auto h-full w-full p-4" />} locale={locale} large={i === 0} />
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {onPlate.length > 0 ? (
        <div>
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

      {eventTypes.length > 0 ? (
        <section aria-labelledby="celebrations">
          <MeniscusEdge from="ivory" to="forest" />
          <DaysStreet
            title={t("home.celebrations.title")}
            lead={t("home.celebrations.lead")}
            days={eventTypes.map((e) => ({
              id: e.id,
              slug: e.slug,
              art: e.illustrationKey,
              name: e.name[locale],
              text: e.illustrationKey ? t(`home.celebrations.${e.illustrationKey}`) : "",
              gallery: real.some((g) => g.eventType?.slug === e.slug && g.picture) ? t("home.celebrations.gallery", { name: e.name[locale] }) : null,
            }))}
          />
          <MeniscusEdge from="forest" to="ivory" />
        </section>
      ) : null}

      {pictures.length > 0 ? (
        <Section labelledBy="pictures">
          <SectionTitle id="pictures">{t("home.gallery.title")}</SectionTitle>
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
        <BookingSteps steps={STEP_KEYS.map((key) => ({ key, title: t(`home.process.steps.${key}.title`), text: t(`home.process.steps.${key}.text`) }))} />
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
