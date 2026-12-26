import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { AbstractIntlMessages } from "next-intl";
import { getMessages } from "next-intl/server";
import { BackLink } from "@/components/admin/back-link";
import { MergedMessages } from "@/components/merged-messages";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, formatTime, toLocalDate } from "@/core/dates";
import { suggestedCharge } from "@/core/finance";
import { formatBp, formatINR } from "@/core/money";
import { localPhone } from "@/core/validation";
import { ownerPage } from "@/lib/auth/page-guards";
import { VendorBoard } from "@/modules/assignments/components/admin/vendor-board";
import { findCandidates, listBookingWork, servicesWithoutVendor } from "@/modules/assignments/queries";
import { dayWarnings } from "@/modules/bookings/availability";
import { CorrectionForm, NotesForm } from "@/modules/bookings/components/admin/case-extras";
import { DetailsForm } from "@/modules/bookings/components/admin/details-form";
import { History } from "@/modules/bookings/components/admin/history";
import { MoneyFacts } from "@/modules/bookings/components/admin/money-facts";
import { OpenMarker } from "@/modules/bookings/components/admin/open-marker";
import { Cancellation, type ChargeHint, NextStep } from "@/modules/bookings/components/admin/stage-panel";
import { CaseStatus } from "@/modules/bookings/components/admin/status-pill";
import { getCaseMoney } from "@/modules/bookings/money";
import { findCaseChoices, getCase, listChanges } from "@/modules/bookings/queries";
import { getBookingRules } from "@/modules/business/queries";
import { PaymentForm } from "@/modules/payments/components/admin/payment-form";
import { PaymentList } from "@/modules/payments/components/admin/payment-list";
import { listBookingPayments } from "@/modules/payments/queries";
import { BookingChanges, BookingQuotations } from "@/modules/quotations/components/admin/booking-price";
import { listRevisions } from "@/modules/quotations/queries";

export const metadata: Metadata = { title: "Booking" };
export const instant = false;

const hintOf = (s: ReturnType<typeof suggestedCharge>): ChargeHint | null =>
  s && {
    paise: s.paise,
    text: `Your rules say ${formatBp(s.percentBp)} when the event is ${s.days} ${s.days === 1 ? "day" : "days"} away: ${formatINR(s.paise)}. You decide.`,
  };

/** One booking, from the request to the end: the page the owner works from. */
export default async function BookingPage({ params }: PageProps<"/admin/bookings/[id]">) {
  const owner = await ownerPage();
  const [booking, choices] = await Promise.all([getCase(owner, (await params).id), findCaseChoices(owner)]);
  if (!booking) notFound();
  const over = ["COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"].includes(booking.status);
  const [warnings, revisions, changes, work, candidates, payments, money, rules, texts] = await Promise.all([
    over ? [] : dayWarnings(owner, booking.eventDate, booking.id),
    listRevisions(owner, booking.id),
    listChanges(owner, booking.id),
    listBookingWork(owner, booking),
    findCandidates(owner, booking),
    listBookingPayments(owner, booking.id),
    getCaseMoney(owner, booking.id),
    getBookingRules(owner),
    getMessages({ locale: "en" }),
  ]);
  const today = toLocalDate();
  const missing = servicesWithoutVendor(booking.services, work).map((s) => s.name);
  const hint = hintOf(suggestedCharge(rules.cancellationTiers, { agreedPaise: booking.agreedPaise, eventDate: booking.eventDate, today }));
  const { customer } = booking;
  const when = booking.eventDate
    ? `${formatDate(booking.eventDate, "en", "full")}${booking.startTime && booking.endTime ? `, ${formatTime(booking.startTime, "en")} to ${formatTime(booking.endTime, "en")}` : ""}`
    : "Date not fixed";
  return (
    <>
      {booking.status === "ENQUIRY_SUBMITTED" ? <OpenMarker enquiryId={booking.enquiryId} /> : null}
      <BackLink href="/admin/bookings">Bookings</BackLink>
      <PageHeader title={`${booking.eventName}, ${customer.name}`} description={`${booking.number}. ${when}.`} />
      <div className="mb-6 flex flex-wrap items-center gap-3">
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
      <section aria-labelledby="next-heading" className="mb-8 max-w-3xl rounded-panel border border-line bg-white p-4 sm:p-5">
        <h2 id="next-heading" className="mb-1.5 font-display text-h4 text-forest">
          Next step
        </h2>
        {warnings.length > 0 ? <p className="mb-2 font-medium text-warning">{warnings.join(" ")}</p> : null}
        <NextStep booking={booking} advanceLeftPaise={money?.advanceLeftPaise ?? 0} missing={missing} />
      </section>
      {booking.cancellation?.status === "requested" ? (
        <PanelSection title="They want to cancel">
          <Cancellation key={booking.version} booking={booking} hint={hint} />
        </PanelSection>
      ) : null}
      {changes.length > 0 ? (
        <PanelSection title="Changes they asked for">
          <BookingChanges booking={booking} changes={changes} />
        </PanelSection>
      ) : null}
      <PanelSection
        title="Price"
        description={
          booking.agreedPaise === null
            ? "What you offer the customer. Nothing is agreed until they accept."
            : `Agreed: ${formatINR(booking.agreedPaise)}, with an advance of ${formatINR(booking.advanceRequiredPaise ?? 0)}.`
        }
      >
        <BookingQuotations booking={booking} revisions={revisions} />
      </PanelSection>
      {money ? (
        <div id="payments" className="scroll-mt-24 border-t border-line pt-8">
          <PanelSection title="Payments" description="Money you have really received and checked. The customer is told about each one.">
            <div className="flex flex-col gap-6">
              <MoneyFacts money={money} />
              <PaymentList payments={payments} />
              {money.cancelled ? null : (
                <details className="rounded-panel border border-line bg-white" open={booking.status === "AWAITING_ADVANCE"}>
                  <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-medium text-forest">Record a payment</summary>
                  <div className="border-t border-line p-4">
                    <PaymentForm bookingId={booking.id} duePaise={money.outstandingPaise} advanceLeftPaise={money.advanceLeftPaise} today={today} />
                  </div>
                </details>
              )}
            </div>
          </PanelSection>
        </div>
      ) : null}
      <section id="vendors" aria-labelledby="vendors-heading" className="scroll-mt-24 border-t border-line py-8">
        <h2 id="vendors-heading" className="font-display text-h4 text-forest">
          Vendors
        </h2>
        <p className="mb-5 max-w-measure text-charcoal-muted">Their prices and what is left for you are only for you. A vendor never sees what the customer pays.</p>
        <MergedMessages messages={{ assignment: texts.assignment, booking: { steps: texts.booking.steps } } as AbstractIntlMessages}>
          <VendorBoard booking={booking} work={work} candidates={candidates} today={today} />
        </MergedMessages>
      </section>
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
      {booking.cancellation?.status === "requested" ? null : (
        <PanelSection title="Cancelling">
          <Cancellation key={booking.version} booking={booking} hint={hint} />
        </PanelSection>
      )}
      <PanelSection title="History" description="Every step with its time. It cannot be changed.">
        <div className="flex flex-col gap-6">
          <History entries={booking.history} />
          <CorrectionForm id={booking.id} version={booking.version} status={booking.status} />
        </div>
      </PanelSection>
    </>
  );
}
