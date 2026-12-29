import { SearchIcon } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import { getTranslations } from "next-intl/server";
import { PageTop, Section, SectionTitle } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { DrawingsNote } from "@/components/site/site-picture";
import { ServiceCard } from "@/components/site/service-card";
import { ServiceParade } from "@/components/site/stage/page-stage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { CategoryRows } from "@/modules/catalog/components/category-rows";
import type { PublicCategory, PublicService } from "@/modules/catalog/dto";
import { listPublicCategories, listPublicServices } from "@/modules/catalog/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/services">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.services");
  return pageMetadata({ locale, path: "/services", title: t("title"), description: t("description") });
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim().slice(0, 100) : "");

function ServiceList({ services, categories, locale }: { services: PublicService[]; categories: PublicCategory[]; locale: Locale }) {
  return (
    <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-4">
      {services.map((s) => (
        <li key={s.id}>
          <ServiceCard service={s} art={categories.find((c) => c.slug === s.category.slug)?.illustrationKey ?? null} locale={locale} />
        </li>
      ))}
    </ul>
  );
}

/** Every kind of service, and the single services in them with search and a filter (PUB-03). Works without JavaScript. */
export default async function ServicesPage({ params, searchParams }: PageProps<"/[locale]/services">) {
  const locale = (await params).locale as Locale;
  const query = await searchParams;
  const q = one(query.q);
  const kind = one(query.kind);
  const ctx = await siteContext();
  const [t, categories, services, all] = await Promise.all([
    getTranslations("site"),
    listPublicCategories(ctx),
    listPublicServices(ctx, { ...(q ? { q } : {}), ...(kind ? { categorySlug: kind } : {}) }),
    listPublicServices(ctx),
  ]);
  const withServices = categories.filter((c) => all.some((s) => s.category.slug === c.slug));
  const searching = Boolean(q || kind);
  return (
    <>
      <PageTop
        title={t("services.title")}
        lead={t("services.lead")}
        band={searching ? undefined : <ServiceParade items={categories.map((c) => ({ slug: c.slug, name: c.name[locale], art: c.illustrationKey ?? "custom" }))} />}
      >
        <Button asChild size="lg" className="mt-6">
          <Link href="/build/event">{t("common.planEvent")}</Link>
        </Button>
      </PageTop>
      <Section className="py-10 lg:py-16">
        {all.length > 0 ? (
          <div className="mb-10 lg:mb-14">
            <Form action={`/${locale}/services`} role="search" className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
              <label className="flex flex-col gap-1.5 font-medium">
                {t("services.search")}
                <Input type="search" name="q" defaultValue={q} key={q} />
              </label>
              <label className="flex flex-col gap-1.5 font-medium">
                {t("services.filter")}
                <select name="kind" defaultValue={kind} key={kind} className="h-11 rounded-crisp border border-line-strong bg-white px-3 font-normal">
                  <option value="">{t("common.all")}</option>
                  {withServices.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name[locale]}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" variant="secondary">
                <SearchIcon aria-hidden="true" />
                {t("services.go")}
              </Button>
            </Form>
            {!searching ? null : services.length === 0 ? (
              <EmptyState
                className="mt-10"
                title={t("services.none")}
                description={t("services.noneBody")}
                action={
                  <Button asChild variant="secondary">
                    <Link href="/services">{t("services.clear")}</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <p className="mt-6 text-charcoal-muted" role="status">
                  {t("services.count", { count: services.length })}
                </p>
                <ServiceList services={services} categories={categories} locale={locale} />
              </>
            )}
          </div>
        ) : null}
        {searching ? null : (
          <CategoryRows categories={categories} locale={locale} hrefOf={(c) => `/services/${c.slug}`} />
        )}
        {searching || services.length === 0 ? null : (
          <section aria-labelledby="single" className="mt-16 lg:mt-24">
            <SectionTitle id="single" lead={t("services.singleLead")}>
              {t("services.single")}
            </SectionTitle>
            <ServiceList services={services} categories={categories} locale={locale} />
          </section>
        )}
        {[...(searching ? [] : categories), ...services].some((x) => !x.imageUrl) ? <DrawingsNote>{t("common.drawings")}</DrawingsNote> : null}
      </Section>
    </>
  );
}
