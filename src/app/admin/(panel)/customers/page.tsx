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
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { CUSTOMER_VIEWS, type CustomerView, listCustomers } from "@/modules/customers/queries";

export const metadata: Metadata = { title: "Customers" };
export const instant = false;

const PATH = "/admin/customers";
const LABELS: Record<CustomerView, string> = { all: "All", blocked: "Blocked", deletion: "Asked for deletion" };

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const q = oneParam(query.q);
  const view = CUSTOMER_VIEWS.find((v) => v === query.view) ?? "all";
  const page = pageNumber(query.page);
  const { items, totalPages } = await listCustomers(owner, { q, view, page });
  const href = (over: Record<string, string>) => {
    const params = new URLSearchParams({ ...(view === "all" ? {} : { view }), ...(q ? { q } : {}), ...over });
    return params.size > 0 ? `${PATH}?${params}` : PATH;
  };
  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone who registered, and those you added yourself."
        actions={
          <Button asChild>
            <Link href={`${PATH}/new`}>Add customer</Link>
          </Button>
        }
      />
      <ViewTabs
        label="Customer lists"
        current={view}
        tabs={CUSTOMER_VIEWS.map((v) => ({ key: v, label: LABELS[v], href: v === "all" ? PATH : `${PATH}?view=${v}` }))}
      />
      <ListSearch path={PATH} label="Search by name, phone or email" value={q} keep={{ view: view === "all" ? undefined : view }} />
      <ResponsiveTable
        caption="Customers, newest first"
        rows={items}
        rowKey={(r) => r.id}
        empty={
          <EmptyState
            title={q ? `Nobody found for “${q}”` : "No customers here"}
            description={q ? "Try the start of the name, the phone number or the email." : undefined}
          />
        }
        columns={[
          {
            key: "name",
            header: "Name",
            primary: true,
            cell: (r) => (
              <Link href={`${PATH}/${r.id}`} className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4">
                {r.name}
              </Link>
            ),
          },
          { key: "phone", header: "Phone", cell: (r) => <span className="tabular-nums">{r.phone || "None"}</span> },
          { key: "email", header: "Email", cell: (r) => <span className="wrap-anywhere">{r.email || "None"}</span> },
          { key: "since", header: "Since", cell: (r) => formatDate(r.createdAt, "en") },
          {
            key: "status",
            header: "Account",
            cell: (r) =>
              r.blocked ? (
                <StatusPill tone="danger">Blocked</StatusPill>
              ) : r.deletionRequested ? (
                <StatusPill tone="warning">Asked for deletion</StatusPill>
              ) : r.registered ? (
                <StatusPill tone="success">Registered</StatusPill>
              ) : (
                <StatusPill tone="neutral">No login</StatusPill>
              ),
          },
        ]}
      />
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={(p) => href({ page: String(p) })} linkAs={Link} />
    </>
  );
}
