import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { listWaitingVendors, type WaitingVendor } from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Waiting for you" };
export const instant = false;

const what = (v: WaitingVendor) =>
  [
    v.services ? "a change of services" : null,
    v.rates > 0 ? (v.rates === 1 ? "1 rate" : `${v.rates} rates`) : null,
    v.photos > 0 ? (v.photos === 1 ? "1 photo" : `${v.photos} photos`) : null,
  ]
    .filter(Boolean)
    .join(", ");

export default async function WaitingVendorsPage() {
  const owner = await ownerPage();
  const vendors = await listWaitingVendors(owner);
  return (
    <>
      <BackLink href="/admin/vendors">Vendors</BackLink>
      <PageHeader
        title="Waiting for you"
        description="Rates, photos and changes of services that vendors sent. Open the vendor to approve or reject them."
      />
      <ResponsiveTable
        caption="Vendors who wait for an answer, longest waiting first"
        rows={vendors}
        rowKey={(v) => v.id}
        empty={<EmptyState title="Nothing is waiting for you" />}
        columns={[
          {
            key: "name",
            header: "Business",
            primary: true,
            cell: (v) => (
              <Link
                href={`/admin/vendors/${v.id}`}
                className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4"
              >
                {v.businessName}
              </Link>
            ),
          },
          { key: "what", header: "To approve", cell: what },
          { key: "since", header: "Waiting since", cell: (v) => formatDate(v.since, "en") },
        ]}
      />
    </>
  );
}
