import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { countWaitingQuotes } from "@/modules/assignments/queries";
import { countCases } from "@/modules/bookings/queries";
import { getSetupSteps } from "@/modules/business/setup";
import { countCustomers } from "@/modules/customers/queries";
import { countVendors } from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Dashboard" };
export const instant = false;

/** Only figures that exist today (ADM-01, HON-03). Money joins them with the reports of Phase 8. */
export default async function DashboardPage() {
  const owner = await ownerPage();
  const [cases, quotes, steps, customers, approved, pending] = await Promise.all([
    countCases(owner),
    countWaitingQuotes(owner),
    getSetupSteps(owner),
    countCustomers(owner),
    countVendors(owner, "approved"),
    countVendors(owner, "pending"),
  ]);
  const open = steps.filter((s) => !s.done);
  const figures = [
    { label: "New enquiries", href: "/admin/enquiries", value: cases.fresh, meaning: "Requests you have not opened yet." },
    { label: "Vendor prices to answer", href: "/admin/assignments?view=answers", value: quotes, meaning: "Vendors who wait for your yes or no." },
    { label: "Waiting for advance", href: "/admin/bookings?view=advance", value: cases.advance, meaning: "The customer accepted a price; the advance is not there yet." },
    { label: "Upcoming events", href: "/admin/bookings?view=upcoming", value: cases.upcoming, meaning: "Confirmed bookings that are not over." },
    { label: "Customers", href: "/admin/customers", value: customers, meaning: "Everyone with a customer record, registered or added by you." },
    { label: "Approved vendors", href: "/admin/vendors?status=approved", value: approved, meaning: "Vendors who can use the vendor panel." },
    { label: "Vendors to approve", href: "/admin/vendors?status=pending", value: pending, meaning: "Registered and waiting for your decision." },
  ];
  return (
    <>
      <PageHeader title="Dashboard" description="What needs you today." />
      {open.length > 0 ? (
        <p className="mb-6 flex flex-wrap items-center gap-x-4 rounded-panel border border-line bg-white px-5 py-3">
          <Link href="/admin/setup" className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
            Setup guide
          </Link>
          <span className="text-charcoal-muted">
            {steps.length - open.length} of {steps.length} done. Next: {open[0]!.title}.
          </span>
        </p>
      ) : null}
      <dl className="grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        {figures.map((f) => (
          // Seven figures: the last one takes the free place beside it.
          <div key={f.label} className="flex flex-col gap-1 bg-white p-5 sm:last:col-span-2">
            <dt>
              <Link href={f.href} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
                {f.label}
              </Link>
            </dt>
            <dd className="font-display text-display text-forest tabular-nums">{f.value}</dd>
            <dd className="text-small text-charcoal-muted">{f.meaning}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
