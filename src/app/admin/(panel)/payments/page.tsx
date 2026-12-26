import type { Metadata } from "next";
import Link from "next/link";
import { Figures } from "@/components/admin/figures";
import { ListSearch, oneParam } from "@/components/admin/list-search";
import { ViewTabs } from "@/components/admin/view-tabs";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate, toLocalDate } from "@/core/dates";
import { formatINR, sum } from "@/core/money";
import { PAYMENT_METHOD_LABELS } from "@/core/payment-methods";
import { ownerPage } from "@/lib/auth/page-guards";
import type { OwnerActor } from "@/lib/auth/guards";
import { pageNumber } from "@/lib/page-number";
import { PaymentList, PaymentState } from "@/modules/payments/components/admin/payment-list";
import { isOff, PAYMENT_VIEWS, paymentName, type PaymentView } from "@/modules/payments/constants";
import { customersStillPay, openCustomerAccounts } from "@/modules/payments/due";
import { countWaitingPayments, listPayments } from "@/modules/payments/queries";
import { VENDOR_PAYMENT_KIND_LABELS } from "@/modules/vendorPayments/constants";
import { listVendorPayments } from "@/modules/vendorPayments/queries";

export const metadata: Metadata = { title: "Payments" };
export const instant = false;

const PATH = "/admin/payments";
const LINK = "inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4";

/** Money from customers and to vendors, newest first. A payment is written down on the page of its booking. */
export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const q = oneParam(query.q);
  const page = pageNumber(query.page);
  const waiting = await countWaitingPayments(owner);
  const view: PaymentView = PAYMENT_VIEWS.find((v) => v === query.view) ?? "all";
  const href = (v: PaymentView, extra: Record<string, string> = {}) => `${PATH}?${new URLSearchParams({ view: v, ...extra })}`;
  const hrefFor = (p: number) => href(view, { page: String(p), ...(q ? { q } : {}) });
  return (
    <>
      <PageHeader
        title="Payments"
        description="What customers have paid and what vendors have received. To add a payment, open its booking."
        actions={
          <Button asChild variant="secondary">
            <a href={`/api/export/${view === "vendors" ? "vendor-payments" : "payments"}?period=all`} download>
              Export CSV
            </a>
          </Button>
        }
      />
      <ViewTabs
        label="Payment lists"
        current={view}
        tabs={[
          { key: "all", label: "From customers", href: href("all") },
          { key: "check", label: waiting > 0 ? `To check (${waiting})` : "To check", href: href("check") },
          { key: "due", label: "Still to pay", href: href("due") },
          { key: "vendors", label: "To vendors", href: href("vendors") },
        ]}
      />
      {view === "check" || view === "due" ? null : (
        <ListSearch path={PATH} keep={{ view }} label={view === "vendors" ? "Vendor, booking or payment number" : "Customer, booking, receipt or UPI reference"} value={q} />
      )}
      {view === "check" ? <ToCheck owner={owner} page={page} hrefFor={hrefFor} /> : null}
      {view === "due" ? <StillToPay owner={owner} /> : null}
      {view === "vendors" ? <ToVendors owner={owner} q={q} page={page} hrefFor={hrefFor} /> : null}
      {view === "all" ? <FromCustomers owner={owner} q={q} page={page} hrefFor={hrefFor} /> : null}
    </>
  );
}

interface ListProps {
  owner: OwnerActor;
  page: number;
  hrefFor: (page: number) => string;
}

/** Sent in by customers, the oldest first: nobody should wait longer than needed. */
async function ToCheck({ owner, page, hrefFor }: ListProps) {
  const { items, totalPages } = await listPayments(owner, { q: "", page, view: "check" });
  if (items.length === 0) return <EmptyState title="Nothing to check" description="When a customer says that they have paid, it waits here for you. Until you verify it, it does not count." />;
  return (
    <>
      <ul className="flex max-w-3xl flex-col gap-6">
        {items.map((p) => (
          <li key={p.id}>
            <Link href={`/admin/bookings/${p.bookingId}#payments`} prefetch={false} className={LINK}>
              {[p.customer, p.bookingNumber].filter(Boolean).join(", ")}
            </Link>
            <PaymentList payments={[p]} />
          </li>
        ))}
      </ul>
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={hrefFor} linkAs={Link} />
    </>
  );
}

/** Customers with open money: late ones first, then the earliest event. */
async function StillToPay({ owner }: { owner: OwnerActor }) {
  const accounts = await openCustomerAccounts(owner, toLocalDate());
  const owed = sum(accounts.map((a) => Math.max(0, -a.outstandingPaise)));
  return (
    <>
      <Figures
        className="mb-6"
        items={[{ figure: "customerOutstanding", amountPaise: customersStillPay(accounts) }, ...(owed > 0 ? [{ figure: "owedToCustomers" as const, amountPaise: owed }] : [])]}
      />
      <ResponsiveTable
        caption="Customers with open money"
        rows={[...accounts].sort((a, b) => Number(b.overdue) - Number(a.overdue))}
        rowKey={(r) => r.bookingId}
        empty={<EmptyState title="Nobody owes you money" description="Customers of confirmed bookings appear here until they have paid everything." />}
        columns={[
          {
            key: "customer",
            header: "Customer",
            primary: true,
            cell: (r) => (
              <Link href={`/admin/bookings/${r.bookingId}#payments`} prefetch={false} className={LINK}>
                {r.customer || r.number}
              </Link>
            ),
          },
          { key: "booking", header: "Booking", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.number}</span> },
          { key: "event", header: "Event", cell: (r) => <span className="whitespace-nowrap">{r.eventDate ? formatDate(r.eventDate, "en") : "Not fixed"}</span> },
          {
            key: "due",
            header: "Pay by",
            cell: (r) =>
              r.outstandingPaise < 0 ? (
                "You pay them back"
              ) : (
                <span className="inline-flex flex-wrap items-center gap-2 max-md:justify-end">
                  {r.dueOn ? formatDate(r.dueOn, "en") : "Not fixed"}
                  {r.overdue ? <StatusPill tone="danger">Late</StatusPill> : null}
                </span>
              ),
          },
          {
            key: "amount",
            header: "Open",
            numeric: true,
            cell: (r) => <span className="font-medium">{r.outstandingPaise < 0 ? `−${formatINR(-r.outstandingPaise)}` : formatINR(r.outstandingPaise)}</span>,
          },
        ]}
      />
    </>
  );
}

async function FromCustomers({ owner, q, page, hrefFor }: ListProps & { q: string }) {
  const { items, totalPages } = await listPayments(owner, { q, page });
  return (
    <>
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
              <Link href={`/admin/bookings/${r.bookingId}#payments`} prefetch={false} className={LINK}>
                {r.customer || r.bookingNumber}
              </Link>
            ),
          },
          { key: "booking", header: "Booking", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.bookingNumber}</span> },
          { key: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap">{formatDate(r.date, "en")}</span> },
          { key: "kind", header: "For", cell: paymentName },
          { key: "method", header: "How", cell: (r) => <span className="wrap-anywhere">{[PAYMENT_METHOD_LABELS[r.method], r.reference].filter(Boolean).join(", ")}</span> },
          { key: "receipt", header: "Receipt", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.receiptNumber ?? "None"}</span> },
          {
            key: "amount",
            header: "Amount",
            numeric: true,
            cell: (r) => (
              <span className="inline-flex flex-col items-end gap-1">
                <span className={isOff(r) ? "text-charcoal-muted line-through" : "font-medium"}>
                  {r.type === "refund" ? "−" : ""}
                  {formatINR(r.amountPaise)}
                </span>
                <PaymentState payment={r} />
              </span>
            ),
          },
        ]}
      />
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={hrefFor} linkAs={Link} />
    </>
  );
}

async function ToVendors({ owner, q, page, hrefFor }: ListProps & { q: string }) {
  const { items, totalPages } = await listVendorPayments(owner, { q, page });
  return (
    <>
      <ResponsiveTable
        caption="Payments to vendors"
        rows={items}
        rowKey={(r) => r.id}
        empty={
          q ? (
            <EmptyState title="Nothing found" description="Try the name of the vendor or the last digits of the booking number." />
          ) : (
            <EmptyState title="No vendor payments yet" description="Open a booking with a vendor whose price you approved, and record what you paid." />
          )
        }
        columns={[
          {
            key: "vendor",
            header: "Vendor",
            primary: true,
            cell: (r) => (
              <Link href={`/admin/bookings/${r.bookingId}#vendor-payments`} prefetch={false} className={LINK}>
                {r.vendorName}
              </Link>
            ),
          },
          { key: "number", header: "Number", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.number}</span> },
          { key: "booking", header: "Booking", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.bookingNumber}</span> },
          { key: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap">{formatDate(r.date, "en")}</span> },
          { key: "kind", header: "What", cell: (r) => (r.type === "return" ? "Given back" : VENDOR_PAYMENT_KIND_LABELS[r.kind ?? "partial"]) },
          { key: "method", header: "How", cell: (r) => <span className="wrap-anywhere">{[PAYMENT_METHOD_LABELS[r.method], r.reference].filter(Boolean).join(", ")}</span> },
          {
            key: "amount",
            header: "Amount",
            numeric: true,
            cell: (r) => (
              <span className="inline-flex flex-col items-end gap-1">
                <span className={r.status === "void" ? "text-charcoal-muted line-through" : "font-medium"}>
                  {r.type === "return" ? "−" : ""}
                  {formatINR(r.amountPaise)}
                </span>
                {r.status === "void" ? <StatusPill tone="neutral">Void</StatusPill> : null}
              </span>
            ),
          },
        ]}
      />
      <Pagination className="mt-6" page={page} totalPages={totalPages} hrefFor={hrefFor} linkAs={Link} />
    </>
  );
}
