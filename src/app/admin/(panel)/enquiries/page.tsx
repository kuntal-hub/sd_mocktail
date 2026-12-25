import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/admin/action-button";
import { ViewTabs } from "@/components/admin/view-tabs";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import type { BusinessContext } from "@/lib/db/scoped";
import { pageNumber } from "@/lib/page-number";
import { CaseStatus } from "@/modules/bookings/components/admin/status-pill";
import { setMessageStatusAction } from "@/modules/enquiries/actions";
import { listContactMessages, listEnquiries } from "@/modules/enquiries/queries";

export const metadata: Metadata = { title: "Enquiries" };
export const instant = false;

const PATH = "/admin/enquiries";

/** Quotation requests, and messages from the contact form in the second tab (PUB-11, PUB-14). */
export default async function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const messages = query.view === "messages";
  const page = pageNumber(query.page);
  return (
    <>
      <PageHeader
        title="Enquiries"
        description="People who asked for a quotation or wrote to you through the website."
        actions={
          <Button asChild>
            <Link href={`${PATH}/new`}>Write down a request</Link>
          </Button>
        }
      />
      <ViewTabs
        label="Enquiry lists"
        current={messages ? "messages" : "quotes"}
        tabs={[
          { key: "quotes", label: "Quotation requests", href: PATH },
          { key: "messages", label: "Messages", href: `${PATH}?view=messages` },
        ]}
      />
      {messages ? <Messages owner={owner} page={page} /> : <Quotes owner={owner} page={page} />}
    </>
  );
}

async function Quotes({ owner, page }: { owner: BusinessContext; page: number }) {
  const { items, totalPages } = await listEnquiries(owner, page);
  return (
    <>
      <ResponsiveTable
        caption="Quotation requests, newest first"
        rows={items}
        rowKey={(r) => r.id}
        empty={<EmptyState title="No requests yet" description="Requests from the quote form on the website arrive here." />}
        columns={[
          {
            key: "name",
            header: "Name",
            primary: true,
            cell: (r) => (
              <Link href={`${PATH}/${r.id}`} className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4">
                {r.name}
                {r.unread ? <Badge variant="gold" className="ml-2">New</Badge> : null}
              </Link>
            ),
          },
          { key: "number", header: "Number", cell: (r) => <span className="tabular-nums">{r.number}</span> },
          { key: "event", header: "Event", cell: (r) => r.event },
          { key: "date", header: "Event date", cell: (r) => (r.eventDate ? formatDate(r.eventDate, "en") : "Not fixed") },
          { key: "guests", header: "Guests", cell: (r) => <span className="tabular-nums">{r.guests}</span> },
          { key: "sent", header: "Received", cell: (r) => formatDate(new Date(r.submittedAt), "en") },
          { key: "status", header: "Status", cell: (r) => (r.status ? <CaseStatus status={r.status.key} /> : null) },
        ]}
      />
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={(p) => `${PATH}?page=${p}`} linkAs={Link} />
    </>
  );
}

async function Messages({ owner, page }: { owner: BusinessContext; page: number }) {
  const { items, totalPages } = await listContactMessages(owner, page);
  if (items.length === 0) return <EmptyState title="No messages yet" description="Messages from the contact page arrive here." />;
  return (
    <>
      <ul className="flex flex-col gap-4">
        {items.map((m) => (
          <li key={m.id} className="rounded-panel border border-line bg-white p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-medium wrap-anywhere">{m.name}</h2>
              {m.status === "new" ? <StatusPill tone="warning">New</StatusPill> : null}
              <span className="text-small text-charcoal-muted">{formatDate(new Date(m.at), "en")}</span>
            </div>
            <p className="mt-3 max-w-measure whitespace-pre-line wrap-anywhere">{m.message}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button asChild size="sm">
                <a href={`tel:${m.phoneE164}`}>Call {m.phone}</a>
              </Button>
              {m.email ? (
                <Button asChild size="sm" variant="secondary">
                  <a href={`mailto:${m.email}`}>Email</a>
                </Button>
              ) : null}
              <ActionButton size="sm" variant="secondary" action={setMessageStatusAction.bind(null, { id: m.id, status: m.status === "new" ? "read" : "new" })}>
                {m.status === "new" ? "Mark as read" : "Mark as new"}
              </ActionButton>
              <ActionButton size="sm" variant="quiet" action={setMessageStatusAction.bind(null, { id: m.id, status: "archived" })}>
                Archive
              </ActionButton>
            </div>
          </li>
        ))}
      </ul>
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={(p) => `${PATH}?view=messages&page=${p}`} linkAs={Link} />
    </>
  );
}
