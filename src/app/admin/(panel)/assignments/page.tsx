import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ViewTabs } from "@/components/admin/view-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { ASSIGNMENT_STATUS_LABELS } from "@/core/workflow";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { WorkStatus } from "@/modules/assignments/components/work-status";
import { countWaitingQuotes, listWork, WORK_VIEWS, type WorkView } from "@/modules/assignments/queries";

export const metadata: Metadata = { title: "Vendor assignments" };
export const instant = false;

const PATH = "/admin/assignments";
const VIEWS: Record<WorkView, { label: string; empty: string }> = {
  answers: { label: "Prices to answer", empty: "When a vendor sends a price, it waits here for your answer." },
  waiting: { label: "Waiting for vendors", empty: "Requests that vendors have not answered yet appear here." },
  coming: { label: "Agreed and coming", empty: "Vendors whose price you approved appear here, the next event first." },
  done: { label: "Closed", empty: "Finished work, and requests that came to nothing, appear here." },
  all: { label: "All", empty: "Open a booking and ask vendors for a price. Every request appears here." },
};

export default async function AssignmentsPage({ searchParams }: PageProps<"/admin/assignments">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const waiting = await countWaitingQuotes(owner);
  const view = WORK_VIEWS.find((v) => v === query.view) ?? (waiting > 0 ? "answers" : "all");
  const page = pageNumber(query.page);
  const [{ items, totalPages }, services] = await Promise.all([listWork(owner, { view, page }), getTranslations({ locale: "en", namespace: "auth.services" })]);
  return (
    <>
      <PageHeader title="Vendor assignments" description="Who you asked, what they want for it, and who has the job. You decide on the page of the booking." />
      <ViewTabs
        label="Assignment lists"
        current={view}
        tabs={WORK_VIEWS.map((v) => ({ key: v, label: v === "answers" && waiting > 0 ? `${VIEWS[v].label} (${waiting})` : VIEWS[v].label, href: `${PATH}?view=${v}` }))}
      />
      <ResponsiveTable
        caption={VIEWS[view].label}
        rows={items}
        rowKey={(r) => r.id}
        empty={<EmptyState title="Nothing here" description={VIEWS[view].empty} />}
        columns={[
          {
            key: "vendor",
            header: "Vendor",
            primary: true,
            cell: (r) => (
              <Link href={`/admin/bookings/${r.bookingId}#vendors`} className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4">
                {r.vendorName}
              </Link>
            ),
          },
          { key: "services", header: "For", cell: (r) => r.serviceKeys.map((k) => services(k)).join(", ") },
          { key: "booking", header: "Booking", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.bookingNumber}</span> },
          { key: "date", header: "Event date", cell: (r) => (r.eventDate ? <span className="whitespace-nowrap">{formatDate(r.eventDate, "en")}</span> : "Not fixed") },
          { key: "cost", header: "Their price", numeric: true, cell: (r) => (r.costPaise === null ? "Not sent" : formatINR(r.costPaise)) },
          { key: "status", header: "Status", cell: (r) => <WorkStatus status={r.status}>{ASSIGNMENT_STATUS_LABELS[r.status]}</WorkStatus> },
        ]}
      />
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={(p) => `${PATH}?view=${view}&page=${p}`} linkAs={Link} />
    </>
  );
}
