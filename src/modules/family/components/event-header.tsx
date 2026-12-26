import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { daysBetween, formatDate, type LocalDate, toLocalDate } from "@/core/dates";
import { Link } from "@/lib/i18n/navigation";
import { findPersonName } from "@/modules/customers/queries";
import type { Person } from "../access";
import type { OpenedEvent } from "../queries";
import { EventTabs } from "./event-tabs";

/** The top of every page of an event: what it is, when, whose, and the way to its other parts. */
export async function EventHeader({ person, opened }: { person: Person; opened: OpenedEvent }) {
  const { facts, level, event } = opened;
  const [t, current, host] = await Promise.all([getTranslations("family"), getLocale(), level === "host" ? null : findPersonName(person, event.customerId)]);
  const locale = current === "bn" ? "bn" : "en";
  const type = facts.eventType && (facts.eventType[locale] || facts.eventType.en);
  const days = facts.eventDate ? daysBetween(toLocalDate(), facts.eventDate as LocalDate) : -1;
  const line = [
    facts.name ? type : null,
    facts.eventDate ? formatDate(facts.eventDate as LocalDate, locale, "full") : t("dateOpen"),
    days >= 0 && facts.stage !== "cancelled" ? t("countdown", { days }) : null,
    host ? t("hostedBy", { name: host }) : null,
  ].filter(Boolean);
  return (
    <>
      <PageHeader
        title={facts.name || type || t("unnamed")}
        description={line.join(" · ")}
        breadcrumbs={
          <Link href="/account/events" prefetch={false} className="inline-flex min-h-11 items-center self-start text-forest underline underline-offset-4">
            {t("back")}
          </Link>
        }
      />
      <EventTabs eventId={facts.id} />
    </>
  );
}
