import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ListSearch, oneParam } from "@/components/admin/list-search";
import { ViewTabs } from "@/components/admin/view-tabs";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { VENDOR_STATUSES } from "@/core/service-types";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { VENDOR_STATUS_LABELS, VendorStatusPill } from "@/modules/vendors/components/admin/vendor-status";
import { listVendors, listWaitingVendors } from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Vendors" };
export const instant = false;

const PATH = "/admin/vendors";

export default async function VendorsPage({ searchParams }: PageProps<"/admin/vendors">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const q = oneParam(query.q);
  const status = VENDOR_STATUSES.find((s) => s === query.status) ?? null;
  const page = pageNumber(query.page);
  const [{ items, totalPages }, waiting, services] = await Promise.all([
    listVendors(owner, { q, status, page }),
    listWaitingVendors(owner),
    getTranslations({ locale: "en", namespace: "auth.services" }),
  ]);
  const href = (p: number) =>
    `${PATH}?${new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}), page: String(p) })}`;
  return (
    <>
      <PageHeader
        title="Vendors"
        description="Everyone who works with you. Customers never see their contact details."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link href={`${PATH}/waiting`}>{waiting.length > 0 ? `Waiting for you (${waiting.length})` : "Waiting for you"}</Link>
            </Button>
            <Button asChild>
              <Link href={`${PATH}/new`}>Add vendor</Link>
            </Button>
          </>
        }
      />
      <ViewTabs
        label="Vendor lists"
        current={status ?? "all"}
        tabs={[
          { key: "all", label: "All", href: PATH },
          ...VENDOR_STATUSES.map((s) => ({ key: s, label: VENDOR_STATUS_LABELS[s], href: `${PATH}?status=${s}` })),
        ]}
      />
      <ListSearch path={PATH} label="Search by business, phone or email" value={q} keep={{ status: status ?? undefined }} />
      <ResponsiveTable
        caption="Vendors, newest first"
        rows={items}
        rowKey={(r) => r.id}
        empty={<EmptyState title={q ? `No vendor found for “${q}”` : "No vendors here"} />}
        columns={[
          {
            key: "name",
            header: "Business",
            primary: true,
            cell: (r) => (
              <Link href={`${PATH}/${r.id}`} className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4">
                {r.businessName}
              </Link>
            ),
          },
          { key: "contact", header: "Contact", cell: (r) => <span className="wrap-anywhere">{r.contactPerson}</span> },
          { key: "phone", header: "Phone", cell: (r) => <span className="tabular-nums">{r.phone}</span> },
          { key: "services", header: "Services", cell: (r) => r.serviceKeys.map((k) => services(k)).join(", ") },
          { key: "status", header: "Status", cell: (r) => <VendorStatusPill status={r.status} /> },
        ]}
      />
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={href} linkAs={Link} />
    </>
  );
}
