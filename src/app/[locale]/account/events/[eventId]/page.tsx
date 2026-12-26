import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PriceDisplay } from "@/components/ui/price/price-display";
import { formatDate, formatTime, type LocalDate } from "@/core/dates";
import { allows } from "@/core/family";
import { formatINR } from "@/core/money";
import { Link } from "@/lib/i18n/navigation";
import { PLAN_PATHS } from "@/modules/events/constants";
import { VendorWishes } from "@/modules/events/components/vendor-wishes";
import { getSharedEvent } from "@/modules/events/queries";
import { DetailsForm } from "@/modules/family/components/details-form";
import { EventHeader } from "@/modules/family/components/event-header";
import { eventPage } from "@/modules/family/open-page";
import { getEventMoney } from "@/modules/family/queries";
import { MenuText } from "@/modules/menus/components/menu-text";
import { savedPriceView } from "@/modules/menus/price-view";
import { listPublicVendors, wishesOf } from "@/modules/vendors/public";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("family.tabs");
  return { title: t("overview") };
}

/** One event for its host and the family invited to it (CUS-11, §14.11). Money only for those who may see it. */
export default async function EventPage({ params }: PageProps<"/[locale]/account/events/[eventId]">) {
  const { eventId } = await params;
  const opened = await eventPage(eventId);
  const { person, facts, level, event } = opened;
  const [t, b, c, current, plan, money, wishes, canCompare] = await Promise.all([
    getTranslations("family.overview"),
    getTranslations("builder.preview"),
    getTranslations("compare"),
    getLocale(),
    getSharedEvent(person, event._id),
    getEventMoney(person, opened),
    wishesOf(person, event.preferredVendorIds),
    listPublicVendors(person).then((vendors) => vendors.length > 0),
  ]);
  const locale = current === "bn" ? "bn" : "en";
  const say = (text: { en: string; bn: string }) => text[locale] || text.en;
  const none = <span className="text-charcoal-muted">{t("notGiven")}</span>;
  const lines = [
    { label: t("date"), value: facts.eventDate ? formatDate(facts.eventDate as LocalDate, locale, "full") : none },
    { label: t("time"), value: facts.startTime && facts.endTime ? t("timeRange", { from: formatTime(facts.startTime, locale), to: formatTime(facts.endTime, locale) }) : none },
    { label: t("place"), value: facts.place || none },
    { label: t("guests"), value: facts.guests || none },
  ];
  const host = level === "host";
  const draft = facts.stage === "draft";
  const { details } = event;
  return (
    <>
      <EventHeader person={person} opened={opened} />
      <PanelSection title={t("event")} description={!draft && allows(level, "edit") ? t("sent") : undefined}>
        <dl className="flex flex-col gap-3">
          {lines.map((l) => (
            <div key={l.label} className="grid gap-x-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-charcoal-muted">{l.label}</dt>
              <dd className="wrap-anywhere">{l.value}</dd>
            </div>
          ))}
        </dl>
        {host ? (
          <Button asChild variant={draft ? "primary" : "secondary"} className="mt-6">
            <Link href={draft ? `${PLAN_PATHS[event.kind]}${facts.id}` : `/account/bookings/${facts.bookingId}`}>{draft ? t("open") : t("booking")}</Link>
          </Button>
        ) : null}
      </PanelSection>

      {money ? (
        <PanelSection title={t("moneyTitle")} description={host ? undefined : t("moneyLead")}>
          <dl className="flex flex-col gap-3">
            {[
              { label: t("budget"), value: money.budgetPaise === null ? none : formatINR(money.budgetPaise) },
              ...(money.agreedPaise === null
                ? money.estimate
                  ? [{ label: t("estimate"), value: <PriceDisplay price={savedPriceView(money.estimate)} /> }]
                  : []
                : [
                    { label: t("agreed"), value: formatINR(money.agreedPaise) },
                    { label: t("paid"), value: formatINR(money.receivedPaise) },
                    ...(facts.stage !== "cancelled" && money.agreedPaise > money.receivedPaise ? [{ label: t("left"), value: formatINR(money.agreedPaise - money.receivedPaise) }] : []),
                  ]),
            ].map((l) => (
              <div key={l.label} className="grid gap-x-4 sm:grid-cols-[10rem_1fr]">
                <dt className="text-charcoal-muted">{l.label}</dt>
                <dd className="tabular-nums">{l.value}</dd>
              </div>
            ))}
          </dl>
        </PanelSection>
      ) : null}

      {plan && (plan.services.length > 0 || plan.menu.length > 0) ? (
        <PanelSection title={draft ? t("plan") : t("asked")}>
          <div className="flex flex-col gap-8">
            {plan.services.length > 0 ? <p>{plan.services.map(say).join(", ")}</p> : null}
            {plan.menu.length > 0 ? <MenuText or={b("or")} sections={plan.menu.map((s) => ({ title: say(s.title), places: s.places.map((place) => place.map(say)) }))} /> : null}
          </div>
        </PanelSection>
      ) : null}

      {(draft && host && canCompare) || wishes.length > 0 ? (
        <PanelSection title={c("wishes.title")} description={c("wishes.lead")}>
          {wishes.length > 0 ? <VendorWishes eventId={facts.id} wishes={wishes} canChange={draft && host} /> : <p className="text-charcoal-muted">{c("wishes.none")}</p>}
          {draft && host ? (
            <Button asChild variant="secondary" className="mt-6">
              <Link href={`/compare?event=${facts.id}`}>{c("wishes.compare")}</Link>
            </Button>
          ) : null}
        </PanelSection>
      ) : null}

      {draft && allows(level, "edit") ? (
        <PanelSection title={t("editTitle")}>
          <DetailsForm
            key={event.version}
            values={{
              eventId: facts.id,
              name: event.title,
              eventDate: details.eventDate ?? "",
              startTime: details.startTime ?? "",
              endTime: details.endTime ?? "",
              venue: details.venue,
              place: details.place,
              guests: details.guestCount ? String(details.guestCount) : "",
              notes: details.specialRequirements,
            }}
          />
        </PanelSection>
      ) : null}
    </>
  );
}
