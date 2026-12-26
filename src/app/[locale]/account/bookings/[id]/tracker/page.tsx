import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { LiveTracker } from "@/modules/assignments/components/live-tracker";
import { getTracker } from "@/modules/assignments/tracker-queries";
import { getMyBooking } from "@/modules/bookings/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("booking.day");
  return { title: t("title") };
}

/** The day of the event, as it is reported (§14.12). */
export default async function TrackerPage({ params }: PageProps<"/[locale]/account/bookings/[id]/tracker">) {
  const customer = await customerPage();
  const { id } = await params;
  const now = new Date();
  const [tracker, booking, t, current] = await Promise.all([getTracker(customer, id, now), getMyBooking(customer, id), getTranslations("booking"), getLocale()]);
  if (!tracker || !booking) notFound();
  const locale = current === "bn" ? "bn" : "en";
  return (
    <>
      <Link href={`/account/bookings/${id}`} prefetch={false} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
        {t("day.back")}
      </Link>
      <PageHeader
        title={t("day.title")}
        description={[booking.event[locale] || booking.event.en, booking.eventDate ? formatDate(booking.eventDate, locale, "full") : ""].filter(Boolean).join(", ")}
      />
      {tracker.state === "before" ? (
        <EmptyState title={t("day.beforeTitle")} description={t("day.beforeBody")} />
      ) : (
        <LiveTracker bookingId={id} initial={tracker} now={now.getTime()} />
      )}
    </>
  );
}
