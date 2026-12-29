import { CheckIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type * as React from "react";
import { PageTop, Section, SectionTitle } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { serviceCast } from "@/components/site/stage/cast";
import { PageStage } from "@/components/site/stage/page-stage";
import { ServiceCard } from "@/components/site/service-card";
import { DrawingsNote, UrlPicture } from "@/components/site/site-picture";
import { Button } from "@/components/ui/button";
import { PriceDisplay } from "@/components/ui/price/price-display";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { siteContext } from "@/modules/business/site";
import { FromPrice } from "@/modules/catalog/components/from-price";
import type { PublicServicePrice } from "@/modules/catalog/dto";
import { getPublicService, listPublicCategories, listPublicServices } from "@/modules/catalog/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/services/[category]/[service]">): Promise<Metadata> {
  const { locale: lang, category, service: slug } = await params;
  const locale = lang as Locale;
  const service = await getPublicService(await siteContext(), category, slug);
  if (!service) return {};
  const t = await getTranslations("site.services");
  return pageMetadata({
    locale,
    path: `/services/${category}/${slug}`,
    title: service.name[locale],
    description: service.description[locale] || t("serviceDescription", { name: service.name[locale] }),
    image: service.imageUrl ? { url: service.imageUrl } : null,
  });
}

/** One service (PUB-04): only the parts the owner has filled in. */
export default async function ServicePage({ params }: PageProps<"/[locale]/services/[category]/[service]">) {
  const { locale: lang, category: categorySlug, service: slug } = await params;
  const locale = lang as Locale;
  const ctx = await siteContext();
  const [service, categories, siblings, t] = await Promise.all([
    getPublicService(ctx, categorySlug, slug),
    listPublicCategories(ctx),
    listPublicServices(ctx, { categorySlug }),
    getTranslations(),
  ]);
  if (!service) notFound();
  const art = categories.find((c) => c.slug === categorySlug)?.illustrationKey ?? null;
  const images = service.imageUrls.length > 0 ? service.imageUrls : service.imageUrl ? [service.imageUrl] : [];
  // Nothing written about it yet: the price then takes the whole width instead of standing beside an empty half
  const bare = images.length === 0 && !service.details[locale] && service.includedItems.length === 0 && service.additionalOptions.length === 0;
  const related = siblings.filter((s) => s.id !== service.id).slice(0, 3);
  return (
    <>
      <PageTop title={service.name[locale]} lead={service.description[locale]} stage={images.length === 0 ? <PageStage cast={[serviceCast(service.slug, art)]} /> : undefined}>
        <p className="mt-4">
          <Link href={`/services/${categorySlug}`} className="inline-flex min-h-11 items-center underline underline-offset-4">
            {service.category.name[locale]}
          </Link>
        </p>
      </PageTop>
      <Section className={cn("grid gap-10 py-10 lg:gap-16 lg:py-16", !bare && "lg:grid-cols-[7fr_5fr]")}>
        <div className={cn("flex flex-col gap-10", bare && "hidden")}>
          {images.length > 0 ? (
            <ul className="grid grid-cols-2 gap-3">
              {images.map((src, i) => (
                <li key={src} className={i === 0 ? "col-span-2" : undefined}>
                  <UrlPicture src={src} eager={i === 0} className="aspect-4/3 w-full rounded-crisp object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
          {service.details[locale] ? (
            <Part title={t("site.services.about")}>
              <p className="max-w-measure whitespace-pre-line">{service.details[locale]}</p>
            </Part>
          ) : null}
          {service.includedItems.length > 0 ? (
            <Part title={t("site.services.included")}>
              <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
                {service.includedItems.map((i) => (
                  <li key={i.en} className="flex gap-3">
                    <CheckIcon className="mt-1 size-4 shrink-0 text-success" aria-hidden="true" />
                    {i[locale]}
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
          {service.additionalOptions.length > 0 ? (
            <Part title={t("site.services.options")}>
              <ul>
                {service.additionalOptions.map((o) => (
                  <PriceRow key={o.id} item={o} locale={locale} />
                ))}
              </ul>
            </Part>
          ) : null}
        </div>
        <aside className={cn("grid h-fit gap-6 rounded-panel border border-line bg-white p-6 lg:p-8", bare ? "lg:grid-flow-col lg:auto-cols-fr lg:gap-12" : "lg:sticky lg:top-24")}>
          <div>
            <h2 className="font-display text-h4 text-forest">{t("site.services.price")}</h2>
            {service.prices.length > 0 ? (
              <ul className="mt-2">
                {service.prices.map((p) => (
                  <PriceRow key={p.id} item={p} locale={locale} />
                ))}
              </ul>
            ) : (
              <p className="mt-2">
                <FromPrice service={service} size="md" />
              </p>
            )}
          </div>
          <div>
            <h2 className="font-display text-h4 text-forest">{t("site.services.availability")}</h2>
            <p className="mt-1 whitespace-pre-line">{service.availabilityNote[locale] || t("site.services.availabilityAsk")}</p>
          </div>
          {service.zones.length > 0 ? (
            <div>
              <h2 className="font-display text-h4 text-forest">{t("site.services.areas")}</h2>
              <p className="mt-1">{service.zones.map((z) => z.name[locale]).join(", ")}</p>
            </div>
          ) : null}
          <Button asChild size="lg" className="mt-2 w-full lg:self-center">
            <Link href={{ pathname: "/quote", query: { service: service.slug } }}>{t("site.services.quote")}</Link>
          </Button>
        </aside>
      </Section>
      {related.length > 0 ? (
        <Section labelledBy="related" className="pt-0 lg:pt-0">
          <SectionTitle id="related">{t("site.services.related", { name: service.category.name[locale] })}</SectionTitle>
          <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-3">
            {related.map((s) => (
              <li key={s.id}>
                <ServiceCard service={s} art={art} locale={locale} />
              </li>
            ))}
          </ul>
          {related.some((s) => !s.imageUrl) ? <DrawingsNote>{t("site.common.drawings")}</DrawingsNote> : null}
        </Section>
      ) : null}
    </>
  );
}

/** One price or extra: "From ₹X per hour", or Price on Request. */
async function PriceRow({ item, locale }: { item: PublicServicePrice; locale: Locale }) {
  const t = await getTranslations("catalog.unit");
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-6 border-b border-line py-3">
      <span>{item.name[locale]}</span>
      <span className="flex flex-wrap items-baseline gap-x-1.5">
        <PriceDisplay price={item.price} framing={item.startsAt ? "from" : "total"} size="sm" />
        {item.price.status !== "ON_REQUEST" && item.unit !== "FIXED" ? (
          <span className="text-small text-charcoal-muted">{item.unitLabel[locale] || t(item.unit)}</span>
        ) : null}
      </span>
    </li>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 font-display text-h3 text-forest">{title}</h2>
      {children}
    </section>
  );
}
