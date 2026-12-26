import type { Metadata } from "next";
import Form from "next/form";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { PictureGrid } from "@/components/site/lightbox";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { BUDGET_RANGES } from "@/modules/gallery/constants";
import { forLightbox } from "@/modules/gallery/present";
import { listPublicGallery, type PublicGalleryItem } from "@/modules/gallery/queries";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/gallery">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.gallery");
  return pageMetadata({ locale, path: "/gallery", title: t("title"), description: t("description") });
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : "");

/** Only choices that lead to a picture. */
function choices(items: PublicGalleryItem[], locale: Locale) {
  const collect = (tags: ({ slug: string; name: Record<Locale, string> } | null)[]) =>
    [...new Map(tags.flatMap((tag) => (tag ? [[tag.slug, tag.name[locale]] as const] : []))).entries()].map(([value, label]) => ({ value, label }));
  return {
    event: collect(items.map((i) => i.eventType)),
    service: collect(items.flatMap((i) => i.categories)),
    theme: collect(items.map((i) => i.theme)),
    budget: BUDGET_RANGES.filter((b) => items.some((i) => i.budgetRange === b)),
  };
}

/** The gallery with filters in the address, so a view can be shared (PUB-08). */
export default async function GalleryPage({ params, searchParams }: PageProps<"/[locale]/gallery">) {
  const locale = (await params).locale as Locale;
  const query = await searchParams;
  const now = { event: one(query.event), service: one(query.service), theme: one(query.theme), budget: one(query.budget) };
  const ctx = await siteContext();
  const [t, all, items] = await Promise.all([
    getTranslations("site.gallery"),
    listPublicGallery(ctx),
    listPublicGallery(ctx, { eventType: now.event, category: now.service, theme: now.theme, budget: now.budget }),
  ]);
  const options = choices(all, locale);
  const fields = [
    { name: "event", label: t("event"), options: options.event },
    { name: "service", label: t("service"), options: options.service },
    { name: "theme", label: t("theme"), options: options.theme },
    { name: "budget", label: t("budgetLabel"), options: options.budget.map((value) => ({ value, label: t(`budget.${value}`) })) },
  ].filter((f) => f.options.length > 1) as { name: keyof typeof now; label: string; options: { value: string; label: string }[] }[];
  const filtered = Object.values(now).some(Boolean);
  return (
    <>
      <PageTop title={t("title")} lead={all.some((i) => i.sample) ? t("sampleLead") : t("lead")} />
      <Section className="py-10 lg:py-14">
        {all.length === 0 ? (
          <EmptyState title={t("empty")} description={t("emptyBody")} />
        ) : (
          <>
            {fields.length > 0 ? (
              <Form action={`/${locale}/gallery`} aria-label={t("filters")} className="grid grid-cols-2 items-end gap-3 lg:flex">
                {fields.map((f) => (
                  <label key={f.name} className="flex min-w-0 flex-col gap-1.5 font-medium lg:w-52">
                    {f.label}
                    <select name={f.name} defaultValue={now[f.name]} key={now[f.name]} className="h-11 w-full rounded-crisp border border-line-strong bg-white px-3 font-normal">
                      <option value="">{t("any")}</option>
                      {f.options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <Button type="submit" variant="secondary" className="max-lg:col-span-2">
                  {t("apply")}
                </Button>
              </Form>
            ) : null}
            <p className="mt-6 flex flex-wrap items-center gap-x-6 text-charcoal-muted">
              <span role="status">{t("count", { count: items.length })}</span>
              {filtered ? (
                <Link href="/gallery" className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
                  {t("clear")}
                </Link>
              ) : null}
            </p>
            {items.length === 0 ? (
              <EmptyState className="mt-6" title={t("none")} description={t("noneBody")} />
            ) : (
              <AreaMessages only={["site.gallery", "site.common"]}>
                {/* Pictures keep their own shape: columns, not equal boxes. */}
                <PictureGrid
                  key={Object.values(now).join()}
                  items={await forLightbox(items, locale)}
                  onFirstScreen
                  sizes="(min-width: 1024px) 33vw, (min-width: 480px) 50vw, 100vw"
                  className="mt-4 gap-4 min-[480px]:columns-2 lg:columns-3"
                  itemClassName="mb-4 break-inside-avoid"
                />
              </AreaMessages>
            )}
          </>
        )}
      </Section>
    </>
  );
}
