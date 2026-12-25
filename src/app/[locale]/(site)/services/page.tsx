import { SearchIcon } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import { getTranslations } from "next-intl/server";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { ServiceIllustration } from "@/components/brand/illustrations";
import { PictureNote, UrlPicture } from "@/components/site/site-picture";
import { ServiceCard } from "@/components/site/service-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/states";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { listPublicCategories, listPublicServices } from "@/modules/catalog/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/services">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.services");
  return pageMetadata({ locale, path: "/services", title: t("title"), description: t("description") });
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim().slice(0, 100) : "");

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
      <PageTop title={t("services.title")} lead={t("services.lead")} />
      <Section className="py-10 lg:py-16">
        {all.length > 0 ? (
          <div className="mb-14 lg:mb-20">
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
              <Button type="submit" variant="secondary" aria-label={t("services.search")}>
                <SearchIcon aria-hidden="true" />
              </Button>
            </Form>
            {services.length === 0 ? (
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
                <ul className="mt-4 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                  {services.map((s) => (
                    <li key={s.id}>
                      <ServiceCard
                        service={s}
                        art={categories.find((c) => c.slug === s.category.slug)?.illustrationKey ?? null}
                        note={t("common.illustration")}
                        locale={locale}
                      />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ) : null}
        {searching ? null : (
          <ul className="border-t border-line">
            {categories.map((c) => (
              <li key={c.id} className="border-b border-line">
                <article className="group/line relative grid gap-x-10 gap-y-3 py-6 sm:grid-cols-[12rem_1fr] sm:items-center lg:grid-cols-[14rem_1fr_1fr] lg:py-8">
                  <div className="relative flex aspect-16/10 items-center justify-center overflow-hidden rounded-panel bg-ivory-deep text-forest">
                    {c.imageUrl ? (
                      <UrlPicture src={c.imageUrl} className="size-full object-cover" />
                    ) : c.illustrationKey ? (
                      <>
                        <ServiceIllustration kind={c.illustrationKey} className="h-4/5 w-4/5" />
                        <PictureNote className="top-2 left-2">{t("common.illustration")}</PictureNote>
                      </>
                    ) : null}
                  </div>
                  <h2 className="font-display text-h3 text-forest lg:text-h2">
                    <Link href={`/services/${c.slug}`} className="underline-offset-8 after:absolute after:inset-0 group-hover/line:underline">
                      {c.name[locale]}
                    </Link>
                  </h2>
                  {c.summary[locale] ? <p className="text-charcoal-muted sm:col-start-2 lg:col-start-3 lg:text-lead">{c.summary[locale]}</p> : null}
                </article>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
