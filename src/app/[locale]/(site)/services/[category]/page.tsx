import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { PictureGrid } from "@/components/site/lightbox";
import { PageTop, Section, SectionTitle } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import { StageStill } from "@/components/site/landing/stage-still";
import { ServiceCard } from "@/components/site/service-card";
import { DrawingsNote, UrlPicture } from "@/components/site/site-picture";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { listPublicCategories, listPublicServices } from "@/modules/catalog/queries";
import { forLightbox } from "@/modules/gallery/present";
import { listPublicGallery } from "@/modules/gallery/queries";

export const instant = false;

async function findCategory(slug: string) {
  const ctx = await siteContext();
  const categories = await listPublicCategories(ctx);
  return { ctx, categories, category: categories.find((c) => c.slug === slug) };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/services/[category]">): Promise<Metadata> {
  const { locale, category: slug } = await params;
  const { category } = await findCategory(slug);
  if (!category) return {};
  const lang = locale as Locale;
  const t = await getTranslations("site.services");
  return pageMetadata({ locale: lang, path: `/services/${slug}`, title: category.name[lang], description: category.summary[lang] || t("soon") });
}

/** One kind of service: what it is, what can be booked, and pictures of it (PUB-04). */
export default async function CategoryPage({ params }: PageProps<"/[locale]/services/[category]">) {
  const { locale: lang, category: slug } = await params;
  const locale = lang as Locale;
  const { ctx, categories, category } = await findCategory(slug);
  if (!category) notFound();
  const [t, services, gallery] = await Promise.all([getTranslations("site"), listPublicServices(ctx, { categorySlug: slug }), listPublicGallery(ctx, { category: slug })]);
  const quote = { pathname: "/quote", query: { category: slug } } as const;
  const others = categories.filter((c) => c.slug !== slug);
  return (
    <>
      <PageTop title={category.name[locale]} lead={category.summary[locale]} stage={<PageStage cast={[category.illustrationKey ?? "custom"]} />}>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href={category.illustrationKey === "catering" ? "/build/catering" : `/build/service/${slug}`}>{t("services.plan")}</Link>
          </Button>
          <Button asChild size="lg" variant="secondary">
            <Link href={quote}>{t("services.quote")}</Link>
          </Button>
        </div>
      </PageTop>
      <Section className="flex flex-col gap-16 py-10 lg:gap-24 lg:py-16">
        {services.length > 0 ? (
          <div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-3">
            {services.map((s) => (
              <li key={s.id}>
                <ServiceCard service={s} art={category.illustrationKey} locale={locale} />
              </li>
            ))}
          </ul>
          {services.some((s) => !s.imageUrl) ? <DrawingsNote>{t("common.drawings")}</DrawingsNote> : null}
          </div>
        ) : (
          <div className={category.imageUrl ? "grid items-center gap-8 lg:grid-cols-2 lg:gap-16" : "max-w-3xl"}>
            {category.imageUrl ? (
              <div className="aspect-4/3 overflow-hidden rounded-arch bg-ivory-deep">
                <UrlPicture src={category.imageUrl} className="size-full object-cover" />
              </div>
            ) : null}
            <div>
              {category.subcategories.length > 0 ? (
                <>
                  <h2 className="font-display text-h3 text-forest">{t("services.part", { name: category.name[locale] })}</h2>
                  <ul className="mt-3 mb-6 grid gap-x-8 sm:grid-cols-2">
                    {category.subcategories.map((s) => (
                      <li key={s.id} className="border-b border-line py-2.5">
                        {s.name[locale]}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <p className="max-w-measure text-lead">{t("services.soon")}</p>
              {slug === "catering" ? (
                <Button asChild variant="secondary" className="mt-6">
                  <Link href="/catering">{t("catering.compare")}</Link>
                </Button>
              ) : null}
            </div>
          </div>
        )}
        {gallery.length > 0 ? (
          <section aria-labelledby="pictures">
            <SectionTitle id="pictures">{t("services.pictures")}</SectionTitle>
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
        {others.length > 0 ? (
          <nav aria-labelledby="others">
            <SectionTitle id="others">{t("services.others")}</SectionTitle>
            <ul className="mt-6 -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
              {others.map((c) => (
                <li key={c.id} className="group/other relative w-32 shrink-0 snap-start text-center lg:w-40">
                  <span className="block overflow-hidden rounded-arch bg-forest p-2">
                    <StageStill name={c.illustrationKey ?? "custom"} sizes="10rem" className="aspect-square w-full transition-transform duration-(--dur-panel) ease-out group-hover/other:scale-[1.06]" />
                  </span>
                  <Link href={`/services/${c.slug}`} className="mt-2 inline-block font-medium text-forest underline-offset-4 after:absolute after:inset-0 group-hover/other:underline">
                    {c.name[locale]}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </Section>
    </>
  );
}
