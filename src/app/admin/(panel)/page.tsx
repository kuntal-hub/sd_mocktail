import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { getSetupSteps } from "@/modules/business/setup";
import { countCustomers } from "@/modules/customers/queries";
import { countVendors } from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Dashboard" };
export const instant = false;

/** Only figures that exist today (ADM-01, HON-03). Bookings and money join them in later phases. */
export default async function DashboardPage() {
  const owner = await ownerPage();
  const [steps, customers, approved, pending] = await Promise.all([
    getSetupSteps(owner),
    countCustomers(owner),
    countVendors(owner, "approved"),
    countVendors(owner, "pending"),
  ]);
  const open = steps.filter((s) => !s.done);
  const figures = [
    { label: "Customers", href: "/admin/customers", value: customers, meaning: "Everyone with a customer record, registered or added by you." },
    { label: "Approved vendors", href: "/admin/vendors?status=approved", value: approved, meaning: "Vendors who can use the vendor panel." },
    { label: "Vendors to approve", href: "/admin/vendors?status=pending", value: pending, meaning: "Registered and waiting for your decision." },
  ];
  return (
    <>
      <PageHeader title="Dashboard" description="Enquiries, bookings and money appear here as those parts are built." />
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
      <dl className="grid divide-y divide-line rounded-panel border border-line bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {figures.map((f) => (
          <div key={f.label} className="flex flex-col gap-1 p-5">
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
