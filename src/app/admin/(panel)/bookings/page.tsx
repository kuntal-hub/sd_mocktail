import type { Metadata } from "next";
import Link from "next/link";
import { ListSearch, oneParam } from "@/components/admin/list-search";
import { ViewTabs } from "@/components/admin/view-tabs";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { CaseStatus } from "@/modules/bookings/components/admin/status-pill";
import { CASE_VIEWS, type CaseView, listCases } from "@/modules/bookings/queries";

export const metadata: Metadata = { title: "Bookings" };
export const instant = false;

const PATH = "/admin/bookings";
const VIEWS: Record<CaseView, { label: string; empty: string }> = {
  upcoming: { label: "Upcoming", empty: "Confirmed bookings appear here, the next event first." },
  week: { label: "Next 7 days", empty: "Confirmed events of today and the six days after it appear here." },
  advance: { label: "Waiting for advance", empty: "Bookings whose price the customer accepted appear here until the advance is verified." },
  open: { label: "Being quoted", empty: "Requests that have no accepted price yet appear here." },
  completed: { label: "Completed", empty: "Events that are over appear here." },
  closed: { label: "Cancelled", empty: "Bookings that did not happen appear here." },
  booked: { label: "All with a price", empty: "Every request whose price the customer accepted appears here, finished and cancelled ones included." },
  all: { label: "All", empty: "Every request from the website opens a booking here." },
};

export default async function BookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const q = oneParam(query.q);
  // A search looks everywhere unless a list was chosen.
  const view = CASE_VIEWS.find((v) => v === query.view) ?? (q ? "all" : "upcoming");
  const page = pageNumber(query.page);
  const { items, totalPages } = await listCases(owner, { q, view, page });
  const href = (v: CaseView, extra = "") => `${PATH}?view=${v}${q ? `&q=${encodeURIComponent(q)}` : ""}${extra}`;
  return (
    <>
      <PageHeader
        title="Bookings"
        description="Every event from the first request to the last payment."
        actions={
          <Button asChild variant="secondary">
            <Link href="/admin/enquiries/new">Write down a request</Link>
          </Button>
        }
      />
      <ListSearch path={PATH} label="Booking number or customer" value={q} keep={{ view: oneParam(query.view) }} />
      <ViewTabs label="Booking lists" current={view} tabs={CASE_VIEWS.map((v) => ({ key: v, label: VIEWS[v].label, href: href(v) }))} />
      <ResponsiveTable
        caption={`${VIEWS[view].label} bookings`}
        rows={items}
        rowKey={(r) => r.id}
        empty={
          q ? (
            <EmptyState title="Nothing found" description="Try the last digits of the number, or the first letters of a name." />
          ) : (
            <EmptyState title="Nothing here yet" description={VIEWS[view].empty} />
          )
        }
        columns={[
          {
            key: "customer",
            header: "Customer",
            primary: true,
            cell: (r) => (
              <Link href={`${PATH}/${r.id}`} className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4">
                {r.customer || r.number}
              </Link>
            ),
          },
          { key: "number", header: "Number", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.number}</span> },
          { key: "event", header: "Event", cell: (r) => r.event },
          { key: "date", header: "Date", cell: (r) => (r.eventDate ? formatDate(r.eventDate, "en") : "Not fixed") },
          { key: "guests", header: "Guests", numeric: true, cell: (r) => r.guests ?? "Not given" },
          { key: "agreed", header: "Agreed price", numeric: true, cell: (r) => (r.agreedPaise === null ? "Not yet" : formatINR(r.agreedPaise)) },
          {
            key: "status",
            header: "Status",
            cell: (r) => (
              <span className="inline-flex flex-wrap gap-2 max-md:justify-end">
                <CaseStatus status={r.status} />
                {r.cancellationAsked ? <StatusPill tone="warning">Wants to cancel</StatusPill> : null}
              </span>
            ),
          },
        ]}
      />
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={(p) => href(view, `&page=${p}`)} linkAs={Link} />
    </>
  );
}
