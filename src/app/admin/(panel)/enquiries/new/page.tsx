import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { ListSearch, oneParam } from "@/components/admin/list-search";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { localPhone } from "@/core/validation";
import { ownerPage } from "@/lib/auth/page-guards";
import { findCaseChoices } from "@/modules/bookings/queries";
import { getCustomerRecord, listCustomers } from "@/modules/customers/queries";
import { RecordForm } from "@/modules/enquiries/components/admin/record-form";

export const metadata: Metadata = { title: "Write down a request" };
export const instant = false;

const PATH = "/admin/enquiries/new";

/** A request by phone or in person, or a quotation that starts blank: it needs a customer and an event first. */
export default async function NewEnquiryPage({ searchParams }: PageProps<"/admin/enquiries/new">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const q = oneParam(query.q);
  const [choices, found, customer] = await Promise.all([
    findCaseChoices(owner),
    q ? listCustomers(owner, { q, view: "all", page: 1 }) : null,
    getCustomerRecord(owner, oneParam(query.customer)),
  ]);
  const chosen = customer && !customer.anonymized ? { id: customer.id, name: customer.name } : null;
  return (
    <>
      <BackLink href="/admin/enquiries">Enquiries</BackLink>
      <PageHeader title="Write down a request" description="For someone who called or came to see you. You can make a quotation from it straight away." />
      {chosen ? null : (
        <PanelSection title="Is it a customer you know?" description="Look them up, so everything stays under one name.">
          <ListSearch path={PATH} label="Name, phone or email" value={q} className="mb-3" />
          {found ? (
            found.items.length > 0 ? (
              <ul className="divide-y divide-line rounded-panel border border-line bg-white">
                {found.items.slice(0, 8).map((c) => (
                  <li key={c.id}>
                    <Link href={`${PATH}?customer=${c.id}`} className="flex min-h-11 flex-wrap items-center gap-x-4 px-4 py-2 hover:bg-ivory">
                      <span className="font-medium wrap-anywhere text-forest underline underline-offset-4">{c.name}</span>
                      <span className="text-charcoal-muted tabular-nums">{localPhone(c.phone) || c.email}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-charcoal-muted">Nobody found. Fill in the name and phone number below.</p>
            )
          ) : null}
        </PanelSection>
      )}
      <PanelSection title="The request">
        <RecordForm key={chosen?.id ?? "new"} choices={choices} customer={chosen} />
      </PanelSection>
    </>
  );
}
