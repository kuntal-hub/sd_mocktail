import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { toLocalDate } from "@/core/dates";
import { allows } from "@/core/family";
import { qrPicture } from "@/lib/qr";
import { EventHeader } from "@/modules/family/components/event-header";
import { eventPage } from "@/modules/family/open-page";
import { GuestScreen } from "@/modules/guests/components/guest-screen";
import { invitationReplyUrl, listGuests } from "@/modules/guests/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("guests");
  return { title: t("title") };
}

/** Guests and their answers (§14.6). Phone numbers only reach people who may change the list. */
export default async function GuestsPage({ params }: PageProps<"/[locale]/account/events/[eventId]/guests">) {
  const { eventId } = await params;
  const opened = await eventPage(eventId);
  const { person, facts, level, event } = opened;
  const [t, family, current, rows] = await Promise.all([getTranslations("guests"), getTranslations("family"), getLocale(), listGuests(person, event)]);
  const locale = current === "bn" ? "bn" : "en";
  const canEdit = allows(level, "edit");
  const url = canEdit ? invitationReplyUrl(event, locale) : null;
  return (
    <>
      <EventHeader person={person} opened={opened} />
      <p className="mb-6 max-w-measure">{t("lead")}</p>
      <GuestScreen
        eventId={facts.id}
        eventName={facts.name || (facts.eventType && (facts.eventType[locale] || facts.eventType.en)) || family("unnamed")}
        guests={canEdit ? rows : rows.map((g) => ({ ...g, phone: "" }))}
        booked={facts.guests}
        stage={facts.stage}
        canEdit={canEdit}
        isHost={level === "host"}
        today={facts.stage === "running" || facts.eventDate === toLocalDate()}
        invitation={url ? { url, qr: qrPicture(url) } : null}
      />
    </>
  );
}
