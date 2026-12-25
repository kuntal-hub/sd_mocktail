import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, formatTime } from "@/core/dates";
import { localPhone } from "@/core/validation";
import { ownerPage } from "@/lib/auth/page-guards";
import { CorrectionForm, NotesForm } from "@/modules/bookings/components/admin/case-extras";
import { DetailsForm } from "@/modules/bookings/components/admin/details-form";
import { History } from "@/modules/bookings/components/admin/history";
import { OpenMarker } from "@/modules/bookings/components/admin/open-marker";
import { CaseStatus } from "@/modules/bookings/components/admin/status-pill";
import { findCaseChoices, getCase } from "@/modules/bookings/queries";

export const metadata: Metadata = { title: "Booking" };
export const instant = false;

/** One booking, from the request to the end: the page the owner works from. */
export default async function BookingPage({ params }: PageProps<"/admin/bookings/[id]">) {
  const owner = await ownerPage();
  const [booking, choices] = await Promise.all([getCase(owner, (await params).id), findCaseChoices(owner)]);
  if (!booking) notFound();
  const { customer } = booking;
  const when = booking.eventDate
    ? `${formatDate(booking.eventDate, "en", "full")}${booking.startTime && booking.endTime ? `, ${formatTime(booking.startTime, "en")} to ${formatTime(booking.endTime, "en")}` : ""}`
    : "Date not fixed";
  const over = ["COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"].includes(booking.status);
  return (
    <>
      {booking.status === "ENQUIRY_SUBMITTED" ? <OpenMarker enquiryId={booking.enquiryId} /> : null}
      <BackLink href="/admin/bookings">Bookings</BackLink>
      <PageHeader title={`${booking.eventName}, ${customer.name}`} description={`${booking.number}. ${when}.`} />
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <CaseStatus status={booking.status} />
        {customer.phone ? (
          <Button asChild size="sm" variant="secondary">
            <a href={`tel:${customer.phone}`}>Call {localPhone(customer.phone)}</a>
          </Button>
        ) : null}
        <Button asChild size="sm" variant="quiet">
          <Link href={`/admin/customers/${customer.id}`}>Customer</Link>
        </Button>
        <Button asChild size="sm" variant="quiet">
          <Link href={`/admin/enquiries/${booking.enquiryId}`}>Request as sent</Link>
        </Button>
      </div>
      <PanelSection title="Event" description="The request stays as it was sent. Change here what has been settled since.">
        {over ? (
          <p className="text-charcoal-muted">This booking is closed, so its details stay as they are.</p>
        ) : (
          <DetailsForm key={booking.version} booking={booking} choices={choices} />
        )}
      </PanelSection>
      <PanelSection title="Notes">
        <NotesForm id={booking.id} version={booking.version} notes={booking.ownerNotes} />
      </PanelSection>
      <PanelSection title="History" description="Every step with its time. It cannot be changed.">
        <div className="flex flex-col gap-6">
          <History entries={booking.history} />
          <CorrectionForm id={booking.id} version={booking.version} status={booking.status} />
        </div>
      </PanelSection>
    </>
  );
}
