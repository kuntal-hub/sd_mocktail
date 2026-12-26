import type { Metadata } from "next";
import Link from "next/link";
import { ListSearch, oneParam } from "@/components/admin/list-search";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { localPhone } from "@/core/validation";
import { ownerPage } from "@/lib/auth/page-guards";
import { listCases } from "@/modules/bookings/queries";
import { listCustomers } from "@/modules/customers/queries";
import { listPayments } from "@/modules/payments/queries";
import { REVISION_STATUS_LABELS } from "@/modules/quotations/labels";
import { listQuotations } from "@/modules/quotations/queries";
import { listVendors } from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Search" };
export const instant = false;

const SHOWN = 5;

interface Hit {
  key: string;
  href: string;
  title: string;
  detail: string;
}

/** One search over everything that has a name or a number (ADM-07). */
export default async function SearchPage({ searchParams }: PageProps<"/admin/search">) {
  const owner = await ownerPage();
  const q = oneParam((await searchParams).q);
  const groups = q.length < 2 ? [] : await search(owner, q);
  const found = groups.filter((g) => g.hits.length > 0);
  return (
    <>
      <PageHeader title="Search" description="Names, phone numbers, and the numbers of enquiries, quotations, bookings and receipts." />
      <ListSearch path="/admin/search" label="Name, phone or number" value={q} />
      {q.length < 2 ? (
        <p className="text-charcoal-muted">{q ? "Write at least two letters or digits." : "The last digits of a number are enough."}</p>
      ) : found.length === 0 ? (
        <EmptyState title={`Nothing found for “${q}”`} description="Try the first letters of a name, a phone number, or the last digits of a number." />
      ) : (
        <div className="flex max-w-3xl flex-col gap-10">
          {found.map((g) => (
            <section key={g.title}>
              <h2 className="mb-2 font-display text-h4 text-forest">{g.title}</h2>
              <ul className="divide-y divide-line rounded-panel border border-line bg-white">
                {g.hits.map((hit) => (
                  <li key={hit.key}>
                    <Link href={hit.href} className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 px-4 py-2 hover:bg-ivory">
                      <span className="font-medium wrap-anywhere text-forest underline underline-offset-4">{hit.title}</span>
                      <span className="text-small text-charcoal-muted tabular-nums">{hit.detail}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {g.more ? (
                <Link href={`${g.all}${encodeURIComponent(q)}`} className="mt-1 inline-flex min-h-11 items-center text-forest underline underline-offset-4">
                  All results in {g.title.toLowerCase()}
                </Link>
              ) : null}
            </section>
          ))}
        </div>
      )}
    </>
  );
}

async function search(owner: Awaited<ReturnType<typeof ownerPage>>, q: string): Promise<{ title: string; all: string; more: boolean; hits: Hit[] }[]> {
  const [cases, quotations, customers, vendors, payments] = await Promise.all([
    listCases(owner, { q, view: "all", page: 1, size: SHOWN }),
    listQuotations(owner, { q, view: "all", page: 1, size: SHOWN }),
    listCustomers(owner, { q, view: "all", page: 1 }),
    listVendors(owner, { q, status: null, page: 1 }),
    listPayments(owner, { q, page: 1, size: SHOWN }),
  ]);
  const group = <Row,>(title: string, all: string, result: { items: Row[]; totalPages: number }, hit: (row: Row) => Hit) => ({
    title,
    all,
    more: result.totalPages > 1 || result.items.length > SHOWN,
    hits: result.items.slice(0, SHOWN).map(hit),
  });
  return [
    group("Bookings and enquiries", "/admin/bookings?view=all&q=", cases, (r) => ({
      key: r.id,
      href: `/admin/bookings/${r.id}`,
      title: `${r.customer || r.number}, ${r.event}`,
      detail: [r.number, r.eventDate ? formatDate(r.eventDate, "en") : null, r.statusLabel].filter(Boolean).join(", "),
    })),
    group("Quotations", "/admin/quotations?view=all&q=", quotations, (r) => ({
      key: r.id,
      href: `/admin/quotations/${r.id}`,
      title: `${r.number}, ${r.customer}`,
      detail: [r.totalPaise === null ? null : formatINR(r.totalPaise), REVISION_STATUS_LABELS[r.status]].filter(Boolean).join(", "),
    })),
    group("Customers", "/admin/customers?q=", customers, (r) => ({ key: r.id, href: `/admin/customers/${r.id}`, title: r.name, detail: r.phone ? localPhone(r.phone) : "" })),
    group("Vendors", "/admin/vendors?q=", vendors, (r) => ({ key: r.id, href: `/admin/vendors/${r.id}`, title: r.businessName, detail: localPhone(r.phone) })),
    group("Payments", "/admin/payments?q=", payments, (r) => ({
      key: r.id,
      href: `/admin/bookings/${r.bookingId}#payments`,
      title: `${formatINR(r.amountPaise)}, ${r.customer}`,
      detail: [r.receiptNumber, formatDate(r.date, "en"), r.status === "void" ? "Void" : null].filter(Boolean).join(", "),
    })),
  ];
}
