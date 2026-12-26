import type { Metadata } from "next";
import Link from "next/link";
import { ListSearch, oneParam } from "@/components/admin/list-search";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { PAYMENT_METHOD_LABELS } from "@/core/payment-methods";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { PAYMENT_KIND_LABELS } from "@/modules/payments/constants";
import { listPayments } from "@/modules/payments/queries";

export const metadata: Metadata = { title: "Payments" };
export const instant = false;

const PATH = "/admin/payments";

/** Money from customers, newest first. A payment is written down on the page of its booking. */
export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const q = oneParam(query.q);
  const page = pageNumber(query.page);
  const { items, totalPages } = await listPayments(owner, { q, page });
  return (
    <>
      <PageHeader title="Payments" description="What customers have paid, as you wrote it down. To add one, open its booking." />
      <ListSearch path={PATH} label="Customer, booking, receipt or UPI reference" value={q} />
      <ResponsiveTable
        caption="Payments from customers"
        rows={items}
        rowKey={(r) => r.id}
        empty={
          q ? (
            <EmptyState title="Nothing found" description="Try the last digits of the booking number, or the whole UPI reference." />
          ) : (
            <EmptyState title="No payments yet" description="Open a booking with an accepted price and record what you have received." />
          )
        }
        columns={[
          {
            key: "customer",
            header: "Customer",
            primary: true,
            cell: (r) => (
              <Link href={`/admin/bookings/${r.bookingId}#payments`} className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4">
                {r.customer || r.bookingNumber}
              </Link>
            ),
          },
          { key: "booking", header: "Booking", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.bookingNumber}</span> },
          { key: "date", header: "Received", cell: (r) => <span className="whitespace-nowrap">{formatDate(r.date, "en")}</span> },
          { key: "kind", header: "For", cell: (r) => (r.kind ? PAYMENT_KIND_LABELS[r.kind] : "Refund") },
          { key: "method", header: "How", cell: (r) => <span className="wrap-anywhere">{[PAYMENT_METHOD_LABELS[r.method], r.reference].filter(Boolean).join(", ")}</span> },
          { key: "receipt", header: "Receipt", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.receiptNumber ?? "None"}</span> },
          {
            key: "amount",
            header: "Amount",
            numeric: true,
            cell: (r) =>
              r.status === "void" || r.status === "rejected" ? (
                <span className="inline-flex flex-wrap items-center justify-end gap-2">
                  <s className="text-charcoal-muted">{formatINR(r.amountPaise)}</s>
                  <StatusPill tone="neutral">Void</StatusPill>
                </span>
              ) : (
                formatINR(r.amountPaise)
              ),
          },
        ]}
      />
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={(p) => `${PATH}?page=${p}${q ? `&q=${encodeURIComponent(q)}` : ""}`} linkAs={Link} />
    </>
  );
}
