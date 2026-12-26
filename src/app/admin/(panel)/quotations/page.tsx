import type { Metadata } from "next";
import Link from "next/link";
import { ListSearch, oneParam } from "@/components/admin/list-search";
import { ViewTabs } from "@/components/admin/view-tabs";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { RevisionPill } from "@/modules/quotations/components/admin/revision-pill";
import { REVISION_KIND_LABELS } from "@/modules/quotations/labels";
import { listQuotations, QUOTATION_VIEWS, type QuotationView } from "@/modules/quotations/queries";

export const metadata: Metadata = { title: "Quotations" };
export const instant = false;

const PATH = "/admin/quotations";
const VIEWS: Record<QuotationView, { label: string; empty: string }> = {
  sent: { label: "Waiting", empty: "Quotations that the customer has not answered yet appear here." },
  expiring: { label: "Ending soon", empty: "Quotations whose last day is today or in the next two days appear here." },
  draft: { label: "Drafts", empty: "Quotations you are still working on appear here." },
  answered: { label: "Answered", empty: "What customers accepted, rejected or want changed appears here." },
  expired: { label: "Expired", empty: "Quotations whose last day passed without an answer appear here." },
  all: { label: "All", empty: "Prepare the first quotation from an enquiry or a booking." },
};

export default async function QuotationsPage({ searchParams }: PageProps<"/admin/quotations">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const q = oneParam(query.q);
  const view = QUOTATION_VIEWS.find((v) => v === query.view) ?? (q ? "all" : "sent");
  const page = pageNumber(query.page);
  const { items, totalPages } = await listQuotations(owner, { q, view, page });
  const href = (v: QuotationView, extra = "") => `${PATH}?view=${v}${q ? `&q=${encodeURIComponent(q)}` : ""}${extra}`;
  return (
    <>
      <PageHeader
        title="Quotations"
        description="Every price you offered. What was sent never changes; a change is a new revision."
        actions={
          <Button asChild>
            <Link href={`${PATH}/new`}>New quotation</Link>
          </Button>
        }
      />
      <ListSearch path={PATH} label="Quotation number or customer" value={q} keep={{ view: oneParam(query.view) }} />
      <ViewTabs label="Quotation lists" current={view} tabs={QUOTATION_VIEWS.map((v) => ({ key: v, label: VIEWS[v].label, href: href(v) }))} />
      <ResponsiveTable
        caption={`${VIEWS[view].label} quotations`}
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
            key: "number",
            header: "Number",
            primary: true,
            cell: (r) => (
              <Link href={`${PATH}/${r.id}`} className="inline-flex min-h-11 items-center font-medium whitespace-nowrap text-forest underline underline-offset-4 tabular-nums">
                {r.number}
              </Link>
            ),
          },
          { key: "customer", header: "Customer", cell: (r) => r.customer },
          { key: "kind", header: "Kind", cell: (r) => REVISION_KIND_LABELS[r.kind] },
          { key: "until", header: "Valid until", cell: (r) => (r.validUntil ? formatDate(r.validUntil, "en") : "Not sent") },
          { key: "total", header: "Total", numeric: true, cell: (r) => (r.totalPaise === null ? "Not priced" : formatINR(r.totalPaise)) },
          { key: "status", header: "Status", cell: (r) => <RevisionPill status={r.status} /> },
        ]}
      />
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={(p) => href(view, `&page=${p}`)} linkAs={Link} />
    </>
  );
}
