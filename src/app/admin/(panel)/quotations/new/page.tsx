import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { PickBooking } from "@/modules/quotations/components/admin/owner-buttons";
import { listQuotableCases } from "@/modules/quotations/queries";

export const metadata: Metadata = { title: "New quotation" };
export const instant = false;

export default async function NewQuotationPage() {
  const owner = await ownerPage();
  const bookings = await listQuotableCases(owner);
  return (
    <>
      <BackLink href="/admin/quotations">Quotations</BackLink>
      <PageHeader title="New quotation" />
      <PanelSection title="For a request you have" description="It starts with what is known: the guests, the place and the services they asked for.">
        {bookings.length > 0 ? (
          <PickBooking bookings={bookings} label="Booking" button="Start the quotation" />
        ) : (
          <p className="text-charcoal-muted">No request is waiting for a price at the moment.</p>
        )}
      </PanelSection>
      <PanelSection title="For someone who called or came by" description="A quotation needs a name, a phone number and an event. Write those down first.">
        <Button asChild variant="secondary">
          <Link href="/admin/enquiries/new">Write down a request</Link>
        </Button>
      </PanelSection>
    </>
  );
}
