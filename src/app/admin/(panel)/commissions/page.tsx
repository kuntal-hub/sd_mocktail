import type { Metadata } from "next";
import Link from "next/link";
import { Figures } from "@/components/admin/figures";
import { ViewTabs } from "@/components/admin/view-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate, toLocalDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { CommissionList } from "@/modules/commissions/components/admin/commission-list";
import { COMMISSION_VIEWS, type CommissionView } from "@/modules/commissions/constants";
import { listCommissions, openCommissions } from "@/modules/commissions/queries";
import { openVendorAccounts, vendorsStillGet } from "@/modules/vendorPayments/queries";

export const metadata: Metadata = { title: "Commissions & Vendor Costs" };
export const instant = false;

const PATH = "/admin/commissions";
const EMPTY: Record<CommissionView, { title: string; description?: string }> = {
  due: { title: "No open commissions", description: "Open a booking to add one: to someone who brought it, or from a vendor." },
  paid: { title: "No commission has been paid yet" },
  void: { title: "No void commissions" },
};

/** What is still open with vendors, and every commission (IMP-06, FIN-03). Both belong to a booking and are entered there. */
export default async function CommissionsPage({ searchParams }: PageProps<"/admin/commissions">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const view = COMMISSION_VIEWS.find((v) => v === query.view);
  const page = pageNumber(query.page);
  const [accounts, open, list] = await Promise.all([openVendorAccounts(owner), openCommissions(owner), view ? listCommissions(owner, { view, page }) : null]);
  return (
    <>
      <PageHeader title="Commissions & Vendor Costs" description="What is still open with vendors and with people who bring you bookings. Enter payments on the page of the booking." />
      <Figures
        className="mb-8"
        items={[
          { figure: "vendorOutstanding", amountPaise: vendorsStillGet(accounts) },
          { figure: "commissionsPayable", amountPaise: open.payablePaise },
          { figure: "commissionsReceivable", amountPaise: open.receivablePaise },
        ]}
      />
      <ViewTabs
        label="Lists"
        current={view ?? "vendors"}
        tabs={[
          { key: "vendors", label: "Open with vendors", href: PATH },
          { key: "due", label: "Open commissions", href: `${PATH}?view=due` },
          { key: "paid", label: "Paid", href: `${PATH}?view=paid` },
          { key: "void", label: "Void", href: `${PATH}?view=void` },
        ]}
      />
      {view && list ? (
        <>
          {list.items.length > 0 ? <CommissionList rows={list.items} today={toLocalDate()} withBooking /> : <EmptyState {...EMPTY[view]} />}
          <Pagination className="mt-6" page={page} totalPages={list.totalPages} hrefFor={(p) => `${PATH}?view=${view}&page=${p}`} linkAs={Link} />
        </>
      ) : (
        <ResponsiveTable
          caption="Vendors with open money, earliest event first"
          rows={accounts}
          rowKey={(r) => r.assignmentId}
          empty={<EmptyState title="Nothing is open with vendors" description="A vendor appears here once you approve their price, until they are fully paid." />}
          columns={[
            {
              key: "vendor",
              header: "Vendor",
              primary: true,
              cell: (r) => (
                <Link href={`/admin/bookings/${r.bookingId}#vendor-payments`} prefetch={false} className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4">
                  {r.vendorName}
                </Link>
              ),
            },
            { key: "booking", header: "Booking", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.bookingNumber}</span> },
            { key: "date", header: "Event", cell: (r) => <span className="whitespace-nowrap">{r.eventDate ? formatDate(r.eventDate, "en") : "Not fixed"}</span> },
            { key: "cost", header: "Cost", numeric: true, cell: (r) => formatINR(r.costPaise) },
            { key: "paid", header: "Paid", numeric: true, cell: (r) => formatINR(r.paidPaise) },
            {
              key: "due",
              header: "Due",
              numeric: true,
              cell: (r) => (r.duePaise < 0 ? <span className="text-danger">{formatINR(-r.duePaise)} to get back</span> : <span className="font-medium">{formatINR(r.duePaise)}</span>),
            },
          ]}
        />
      )}
    </>
  );
}
