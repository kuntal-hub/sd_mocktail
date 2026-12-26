import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as React from "react";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { OpenMarker } from "@/modules/bookings/components/admin/open-marker";
import { CaseStatus } from "@/modules/bookings/components/admin/status-pill";
import { RequestedPlanSection } from "@/modules/enquiries/components/admin/requested-plan";
import { getEnquiry } from "@/modules/enquiries/queries";

export const metadata: Metadata = { title: "Enquiry" };
export const instant = false;

/** What one visitor asked for, exactly as sent. The case itself is worked on in the booking. */
export default async function EnquiryPage({ params }: PageProps<"/admin/enquiries/[id]">) {
  const owner = await ownerPage();
  const enquiry = await getEnquiry(owner, (await params).id);
  if (!enquiry) notFound();
  const { phoneE164 } = enquiry;
  return (
    <>
      {enquiry.unread ? <OpenMarker enquiryId={enquiry.id} /> : null}
      <BackLink href="/admin/enquiries">Enquiries</BackLink>
      <PageHeader
        title={`${enquiry.event}, ${enquiry.name}`}
        description={`Request ${enquiry.number}, received ${formatDate(new Date(enquiry.submittedAt), "en", "long")}`}
        actions={
          enquiry.bookingId ? (
            <Button asChild>
              <Link href={`/admin/bookings/${enquiry.bookingId}`}>Open the booking</Link>
            </Button>
          ) : null
        }
      />
      <div className="mb-8 flex flex-wrap items-center gap-3">
        {enquiry.status ? <CaseStatus status={enquiry.status.key} /> : null}
        {phoneE164 ? (
          <>
            <Button asChild size="sm" variant="secondary">
              <a href={`tel:${phoneE164}`}>Call {enquiry.phone}</a>
            </Button>
            <Button asChild size="sm" variant="secondary">
              <a href={`https://wa.me/${phoneE164.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                WhatsApp
              </a>
            </Button>
          </>
        ) : null}
        {enquiry.email ? (
          <Button asChild size="sm" variant="secondary">
            <a href={`mailto:${enquiry.email}`}>Email</a>
          </Button>
        ) : null}
      </div>
      <PanelSection title="What they asked for">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-[10rem_1fr]">
          <Row name="Event date">{enquiry.eventDate ? formatDate(enquiry.eventDate, "en", "long") : "Not fixed yet"}</Row>
          <Row name="Place">{enquiry.place}</Row>
          <Row name="Guests">{enquiry.guests}</Row>
          <Row name="Services">{enquiry.categories.join(", ")}</Row>
          {enquiry.service ? <Row name="Asked about">{enquiry.service}</Row> : null}
          {enquiry.theme ? <Row name="Theme">{enquiry.theme}</Row> : null}
          {enquiry.dishes.length > 0 ? <Row name="Dishes">{enquiry.dishes.join(", ")}</Row> : null}
          {enquiry.wishes.length > 0 ? (
            <Row name="Would like">
              {enquiry.wishes.map((v, i) => (
                <React.Fragment key={v.id}>
                  {i > 0 ? ", " : null}
                  <Link href={`/admin/vendors/${v.id}`} className="text-forest underline underline-offset-4">
                    {v.name}
                  </Link>
                </React.Fragment>
              ))}
            </Row>
          ) : null}
          {enquiry.message ? <Row name="Message">{enquiry.message}</Row> : null}
        </dl>
      </PanelSection>
      <RequestedPlanSection ctx={owner} enquiryId={enquiry.id} />
      <PanelSection title="Who asked">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-[10rem_1fr]">
          <Row name="Name">
            <Link href={`/admin/customers/${enquiry.customerId}`} className="text-forest underline underline-offset-4">
              {enquiry.name}
            </Link>
          </Row>
          <Row name="Phone">{enquiry.phone || "Removed"}</Row>
          <Row name="Email">{enquiry.email || "Not given"}</Row>
          <Row name="Language">{enquiry.locale === "bn" ? "Bengali" : "English"}</Row>
        </dl>
      </PanelSection>
    </>
  );
}

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-charcoal-muted max-sm:-mb-3">{name}</dt>
      <dd className="whitespace-pre-line wrap-anywhere">{children}</dd>
    </div>
  );
}
