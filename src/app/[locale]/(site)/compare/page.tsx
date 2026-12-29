import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { AreaMessages } from "@/components/area-messages";
import { PageTop, Section, SectionTitle } from "@/components/site/section";
import { pageMetadata } from "@/components/site/seo";
import { PageStage } from "@/components/site/stage/page-stage";
import { UrlPicture } from "@/components/site/site-picture";
import { Button } from "@/components/ui/button";
import { PriceDisplay } from "@/components/ui/price/price-display";
import { EmptyState } from "@/components/ui/states";
import { isLocalDate, toLocalDate } from "@/core/dates";
import { SERVICE_KEYS } from "@/core/service-types";
import { getActor } from "@/lib/auth/guards";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { siteContext } from "@/modules/business/site";
import { findCustomerIdByUser } from "@/modules/customers/queries";
import { findEventToChooseFor } from "@/modules/events/queries";
import { type Comparison, compareHref, readComparison } from "@/modules/vendors/compare";
import { CompareDate, PickVendor } from "@/modules/vendors/components/site/compare-controls";
import { CompareTable } from "@/modules/vendors/components/site/compare-table";
import { FeaturedMark } from "@/modules/vendors/components/site/featured-mark";
import { listPublicVendors, vendorsOnDay } from "@/modules/vendors/public";

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/[locale]/compare">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations("compare");
  return pageMetadata({ locale, path: "/compare", title: t("title"), description: t("description") });
}

/** The event a signed-in customer is choosing for. Someone else's, or one that was sent, simply is not there. */
async function openEvent(id: string | null) {
  if (!id) return null;
  const actor = await getActor();
  if (actor?.role !== "customer") return null;
  const customerId = await findCustomerIdByUser(actor, actor.userId);
  return customerId ? findEventToChooseFor({ ...actor, customerId }, id) : null;
}

/** Compare vendors (§14.10): only approved ones the owner has published, the featured ones first. */
export default async function ComparePage({ params, searchParams }: PageProps<"/[locale]/compare">) {
  const locale = (await params).locale as Locale;
  const query = await searchParams;
  await connection(); // "today" below is the day of the visit, never of a page prepared ahead of it
  const ctx = await siteContext();
  const asked = readComparison(query);
  const [t, names, vendors, event] = await Promise.all([getTranslations("compare"), getTranslations("auth.services"), listPublicVendors(ctx), openEvent(asked.eventId)]);
  const services = SERVICE_KEYS.filter((k) => vendors.some((v) => v.serviceKeys.includes(k)));
  const service = services.find((k) => k === asked.service) ?? services[0] ?? null;
  // The day of the event, until the customer looks at another one.
  const own = query.date === undefined && event?.eventDate && isLocalDate(event.eventDate) && event.eventDate >= toLocalDate() ? event.eventDate : null;
  const offered = vendors.filter((v) => service !== null && v.serviceKeys.includes(service));
  const chosen = asked.vendorIds.flatMap((id) => offered.find((v) => v.id === id) ?? []);
  const state: Comparison = { service, vendorIds: chosen.map((v) => v.id), date: asked.date ?? own, eventId: event?.id ?? null };
  const days = state.date ? await vendorsOnDay(ctx, state.vendorIds, state.date) : new Map();

  return (
    <>
      <PageTop title={t("title")} lead={t("lead")} stage={<PageStage cast={[service ?? "customise"]} />}>
        {event ? (
          <p className="mt-6 flex flex-wrap items-center gap-x-4">
            {t("forEvent", { name: event.name || t("unnamedEvent") })}
            <Link href={`/account/events/${event.id}`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
              {t("backToEvent")}
            </Link>
          </p>
        ) : null}
      </PageTop>
      <Section className="flex flex-col gap-12 py-10 lg:py-16">
        {!service ? (
          <EmptyState
            title={t("empty")}
            description={t("emptyBody")}
            action={
              <Button asChild>
                <Link href="/quote">{t("ask")}</Link>
              </Button>
            }
          />
        ) : (
          <AreaMessages only={["compare"]}>
            <div className="flex flex-col gap-8">
              <nav aria-label={t("service")}>
                <p className="mb-3 font-medium">{t("service")}</p>
                <ul className="flex flex-wrap gap-2">
                  {services.map((k) => (
                    <li key={k}>
                      <Link
                        href={compareHref({ ...state, service: k, vendorIds: [] })}
                        scroll={false}
                        aria-current={k === service ? "page" : undefined}
                        className="inline-flex min-h-11 items-center rounded-pill border border-line-strong bg-white px-5 aria-[current=page]:border-forest aria-[current=page]:bg-forest aria-[current=page]:text-ivory"
                      >
                        {names(k)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              <CompareDate state={state} />
            </div>

            <div>
              <SectionTitle>{t("list", { service: names(service) })}</SectionTitle>
              <ul className="mt-8 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                {offered.map((v) => {
                  const photo = v.photos.find((p) => p.serviceKey === service);
                  const price = v.prices.find((p) => p.serviceKey === service);
                  return (
                    <li key={v.id} className="flex flex-col items-start gap-3 border-t border-line pt-5">
                      {photo ? (
                        <div className="aspect-4/3 w-full overflow-hidden rounded-panel bg-ivory-deep">
                          <UrlPicture src={photo.url} className="size-full object-cover" />
                        </div>
                      ) : null}
                      <div>
                        {v.featured ? <FeaturedMark>{t("featured")}</FeaturedMark> : null}
                        <h3 className="font-display text-h4 wrap-anywhere text-forest">{v.name}</h3>
                      </div>
                      {v.summary[locale] ? <p className="line-clamp-3">{v.summary[locale]}</p> : null}
                      <PriceDisplay price={price ? { status: "PRICED", total: price.paise } : { status: "ON_REQUEST" }} framing="from" size="sm" />
                      <PickVendor state={state} id={v.id} name={v.name} />
                    </li>
                  );
                })}
              </ul>
            </div>

            {chosen.length > 0 ? (
              <div id="side">
                <SectionTitle lead={chosen.length === 1 && offered.length > 1 ? t("sideOne") : undefined}>{t("side")}</SectionTitle>
                <div className="mt-8">
                  <CompareTable
                    vendors={chosen}
                    service={service}
                    state={state}
                    days={days}
                    wishes={event && { eventId: event.id, vendorIds: event.vendorIds }}
                    locale={locale}
                  />
                </div>
              </div>
            ) : null}
          </AreaMessages>
        )}
      </Section>
    </>
  );
}