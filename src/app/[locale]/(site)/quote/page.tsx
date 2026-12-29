import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { PageTop, Section } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import type { Locale } from "@/lib/i18n/routing";
import { getSiteProfile, phoneText, siteContext, telLink } from "@/modules/business/site";
import { listEventTypes, listPublicCategories, listPublicServices } from "@/modules/catalog/queries";
import { type QuoteChoices, QuoteForm } from "@/modules/enquiries/components/quote-form";
import { PLATE_DISHES } from "@/modules/enquiries/plate";
import { listPublicThemes } from "@/modules/themes/queries";
import { listPublicVendors } from "@/modules/vendors/public";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/quote">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("site.quote");
  return pageMetadata({ locale, path: "/quote", title: t("title"), description: t("description") });
}

/** Get a quote (PUB-14): the short way to an enquiry, without an account. */
export default async function QuotePage({ params }: PageProps<"/[locale]/quote">) {
  const locale = (await params).locale as Locale;
  const ctx = await siteContext();
  const [t, profile, eventTypes, categories, services, themes, vendors] = await Promise.all([
    getTranslations("site"),
    getSiteProfile(ctx),
    listEventTypes(ctx),
    listPublicCategories(ctx),
    listPublicServices(ctx),
    listPublicThemes(ctx),
    listPublicVendors(ctx),
  ]);
  const named = (x: { slug: string; name: Record<Locale, string> }) => ({ slug: x.slug, name: x.name[locale] });
  const choices: QuoteChoices = {
    eventTypes: eventTypes.map(named),
    categories: categories.map(named),
    themes: themes.map(named),
    vendors: vendors.map((v) => ({ slug: v.id, name: v.name })),
    services: services.map((s) => ({ ...named(s), category: s.category.slug })),
    dishes: PLATE_DISHES.map((d) => ({ key: d.key, name: t(`home.plate.dishes.${d.key}`) })),
  };
  return (
    <div data-no-call="">
      <PageTop title={t("quote.title")} lead={t("quote.lead")} stage={<PageStage cast={["quotation"]} className="max-lg:hidden" />} />
      <Section className="grid gap-14 py-10 lg:grid-cols-[8fr_4fr] lg:gap-20 lg:py-16">
        <AreaMessages only={["enquiry"]}>
          <div>
            <QuoteForm choices={choices} whatsapp={profile.whatsapp} />
          </div>
        </AreaMessages>
        <aside className="h-fit lg:sticky lg:top-24">
          <h2 className="font-display text-h4 text-forest">{t("quote.next")}</h2>
          <ol className="mt-4 flex flex-col gap-4 border-l border-gold pl-5">
            {(["read", "talk", "price"] as const).map((step) => (
              <li key={step}>{t(`quote.steps.${step}`)}</li>
            ))}
          </ol>
          {profile.phone ? (
            <a href={telLink(profile.phone)} className="mt-6 inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
              {t("call.phone", { phone: phoneText(profile.phone) })}
            </a>
          ) : null}
        </aside>
      </Section>
    </div>
  );
}
