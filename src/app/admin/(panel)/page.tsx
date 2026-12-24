import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { countCustomers } from "@/modules/customers/queries";
import { countVendors } from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Dashboard" };
export const instant = false;

/** Only figures that exist today (ADM-01, HON-03). Bookings and money join them in later phases. */
export default async function DashboardPage() {
  const owner = await ownerPage();
  const [customers, approved, pending] = await Promise.all([
    countCustomers(owner),
    countVendors(owner, "approved"),
    countVendors(owner, "pending"),
  ]);
  const figures = [
    { label: "Customers", value: customers, meaning: "Everyone with a customer record, registered or added by you." },
    { label: "Approved vendors", value: approved, meaning: "Vendors who can use the vendor panel." },
    { label: "Vendors to approve", value: pending, meaning: "Registered and waiting for your decision." },
  ];
  return (
    <>
      <PageHeader title="Dashboard" description="Enquiries, bookings and money appear here as those parts are built." />
      <dl className="grid divide-y divide-line rounded-panel border border-line bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {figures.map((f) => (
          <div key={f.label} className="flex flex-col gap-1 p-5">
            <dt className="font-medium text-charcoal">{f.label}</dt>
            <dd className="font-display text-display text-forest tabular-nums">{f.value}</dd>
            <dd className="text-small text-charcoal-muted">{f.meaning}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
