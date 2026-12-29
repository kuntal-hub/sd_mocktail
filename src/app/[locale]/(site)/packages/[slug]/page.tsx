import { CheckIcon, MinusIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type * as React from "react";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import { SitePicture } from "@/components/site/site-picture";
import { Button } from "@/components/ui/button";
import { PriceDisplay } from "@/components/ui/price/price-display";
import { formatINR } from "@/core/money";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { MenuText } from "@/modules/menus/components/menu-text";
import { getPublicPackage } from "@/modules/packages/queries";
import { totalView } from "@/modules/pricing/view";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/packages/[slug]">): Promise<Metadata> {
  const { locale: lang, slug } = await params;
  const locale = lang as Locale;
  const pkg = await getPublicPackage(await siteContext(), slug);
  if (!pkg) return {};
  const t = await getTranslations("site.packages");
  const image = pkg.images[0];
  return pageMetadata({
    locale,
    path: `/packages/${slug}`,
    title: pkg.name[locale],
    description: pkg.description[locale] || t("packageDescription", { name: pkg.name[locale], count: pkg.guests }),
    image: image ? { url: image.src, width: image.width, height: image.height } : null,
  });
}

/** One package (PUB-06): its menu, what is in it and what is not, and the way to make it one's own. */
export default async function PackagePage({ params }: PageProps<"/[locale]/packages/[slug]">) {
  const { locale: lang, slug } = await params;
  const locale = lang as Locale;
  const [pkg, t, types] = await Promise.all([getPublicPackage(await siteContext(), slug), getTranslations("site.packages"), getTranslations("pricing.cateringTypes")]);
  if (!pkg) notFound();
  const { minGuests: min, maxGuests: max } = pkg;
  const range = !pkg.changeable.includes("guests")
    ? null
    : min !== null && max !== null
      ? t("range.both", { min, max })
      : min !== null
        ? t("range.min", { min })
        : max !== null
          ? t("range.max", { max })
          : t("range.any");
  const included = [...pkg.services.map((s) => ({ key: s.id, text: s.name[locale] })), ...pkg.inclusions.map((x) => ({ key: x.en, text: x[locale] }))];
  return (
    <>
      <PageTop title={pkg.name[locale]} lead={pkg.description[locale]} stage={<PageStage cast={pkg.dishes > 0 ? ["custom", "catering"] : ["custom"]} />}>
        <p className="mt-4 flex flex-wrap items-center gap-x-6">
          <Link href="/packages" className="inline-flex min-h-11 items-center underline underline-offset-4">
            {t("back")}
          </Link>
          <span className="text-ivory/85">{pkg.eventTypes.length > 0 ? pkg.eventTypes.map((e) => e.name[locale]).join(", ") : t("anyOccasion")}</span>
        </p>
      </PageTop>
      <Section className="grid gap-10 py-10 lg:grid-cols-[7fr_5fr] lg:gap-16 lg:py-16">
        {/* On a phone the price comes first: it is what people look for. */}
        <aside className="h-fit rounded-panel border border-line bg-white p-6 lg:sticky lg:top-24 lg:order-2 lg:p-8">
          <h2 className="sr-only">{t("price")}</h2>
          <PriceDisplay price={totalView(pkg.price)} size="xl" />
          <p className="mt-1 text-charcoal-muted">{pkg.price.status === "ON_REQUEST" ? t("askPrice") : t("priceFor", { count: pkg.guests })}</p>
          <dl className="mt-6 flex flex-col gap-3 border-t border-line pt-5">
            <Fact label={t("guests")}>{range ? `${pkg.guests} (${range})` : pkg.guests}</Fact>
            <Fact label={t("catering")}>{types(pkg.cateringType)}</Fact>
            {pkg.dishes > 0 ? <Fact label={t("menu")}>{t("dishes", { count: pkg.dishes })}</Fact> : null}
            <Fact label={t("category")}>{t(`categories.${pkg.category}`)}</Fact>
            {pkg.servicesValuePaise ? <Fact label={t("servicesValue")}>{formatINR(pkg.servicesValuePaise)}</Fact> : null}
          </dl>
          <Button asChild size="lg" className="mt-7 w-full">
            <Link href={`/build/package/${pkg.slug}`}>{t("customise")}</Link>
          </Button>
          <Button asChild variant="quiet" className="mt-2 w-full">
            <Link href="/quote">{t("quote")}</Link>
          </Button>
          <p className="mt-4 text-small text-charcoal-muted">{t("estimate")}</p>
        </aside>
        <div className="flex min-w-0 flex-col gap-12">
          {pkg.images.length > 0 ? (
            <ul className="grid grid-cols-2 gap-3">
              {pkg.images.map((picture, i) => (
                <li key={picture.src} className={i === 0 ? "col-span-2" : undefined}>
                  <SitePicture
                    picture={picture}
                    alt=""
                    eager={i === 0}
                    sizes={i === 0 ? "(min-width: 1024px) 55vw, 100vw" : "(min-width: 1024px) 27vw, 50vw"}
                    className="aspect-4/3 rounded-crisp"
                    imgClassName="size-full object-cover"
                  />
                </li>
              ))}
            </ul>
          ) : null}
          {pkg.menu.length > 0 ? (
            <Part title={t("menu")}>
              <MenuText
                or={t("or")}
                // One course alone fills the width; several stand beside each other.
                className={pkg.menu.length === 1 ? "sm:[&_ul]:grid sm:[&_ul]:grid-cols-2 sm:[&_ul]:gap-x-12" : "grid gap-x-12 gap-y-8 sm:grid-cols-2"}
                sections={pkg.menu.map((s) => ({ title: s.title[locale], places: s.places.map((place) => place.map((dish) => dish[locale])) }))}
              />
            </Part>
          ) : null}
          {included.length > 0 ? (
            <Part title={t("included")}>
              <List items={included} icon={<CheckIcon className="mt-1 size-4 shrink-0 text-success" aria-hidden="true" />} />
            </Part>
          ) : null}
          {pkg.exclusions.length > 0 ? (
            <Part title={t("excluded")}>
              <List items={pkg.exclusions.map((x) => ({ key: x.en, text: x[locale] }))} icon={<MinusIcon className="mt-1 size-4 shrink-0 text-charcoal-muted" aria-hidden="true" />} />
            </Part>
          ) : null}
          {pkg.changeable.length > 0 ? (
            <Part title={t("change")}>
              <List items={pkg.changeable.map((part) => ({ key: part, text: t(`parts.${part}`) }))} icon={<CheckIcon className="mt-1 size-4 shrink-0 text-success" aria-hidden="true" />} />
            </Part>
          ) : null}
          {pkg.suggested.length > 0 ? (
            <Part title={t("addOns")}>
              <ul className="flex flex-wrap gap-2">
                {pkg.suggested.map((s) => (
                  <li key={s.id}>
                    <Link
                      href={`/services/${s.categorySlug}/${s.slug}`}
                      className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-line-strong bg-white px-4 hover:border-forest"
                    >
                      <PlusIcon className="size-4 text-gold-ink" aria-hidden="true" />
                      {s.name[locale]}
                    </Link>
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
          {pkg.terms[locale] ? (
            <Part title={t("terms")}>
              <p className="max-w-measure whitespace-pre-line">{pkg.terms[locale]}</p>
            </Part>
          ) : null}
        </div>
      </Section>
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-6">
      <dt className="text-charcoal-muted">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function List({ items, icon }: { items: { key: string; text: string }[]; icon: React.ReactNode }) {
  return (
    <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
      {items.map((i) => (
        <li key={i.key} className="flex gap-3">
          {icon}
          {i.text}
        </li>
      ))}
    </ul>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 font-display text-h3 text-forest">{title}</h2>
      {children}
    </section>
  );
}
