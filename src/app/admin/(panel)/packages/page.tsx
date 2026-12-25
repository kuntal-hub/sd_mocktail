import type { Metadata } from "next";
import Link from "next/link";
import { ViewTabs } from "@/components/admin/view-tabs";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatINR } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { listPackages } from "@/modules/packages/admin-queries";
import { CATEGORY_NAMES, PACKAGE_STATUS_LABELS, PackageStatusPill } from "@/modules/packages/components/admin/names";
import { PACKAGE_STATUSES } from "@/modules/packages/constants";

export const metadata: Metadata = { title: "Packages" };
export const instant = false;

const PATH = "/admin/packages";

export default async function PackagesPage({ searchParams }: PageProps<"/admin/packages">) {
  const owner = await ownerPage();
  const { status: wanted } = await searchParams;
  const status = PACKAGE_STATUSES.find((s) => s === wanted) ?? null;
  const rows = await listPackages(owner, status);
  return (
    <>
      <PageHeader
        title="Packages"
        description="Customers start from a package and make their own version. Yours stays as it is."
        actions={
          <Button asChild>
            <Link href={`${PATH}/new`}>Add package</Link>
          </Button>
        }
      />
      <ViewTabs
        label="Package lists"
        current={status ?? "all"}
        tabs={[
          { key: "all", label: "All", href: PATH },
          ...PACKAGE_STATUSES.map((s) => ({ key: s, label: PACKAGE_STATUS_LABELS[s], href: `${PATH}?status=${s}` })),
        ]}
      />
      <ResponsiveTable
        caption="Packages"
        rows={rows}
        rowKey={(r) => r.id}
        empty={<EmptyState title="No packages here" />}
        columns={[
          {
            key: "name",
            header: "Package",
            primary: true,
            cell: (r) => (
              <Link href={`${PATH}/${r.id}`} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
                {r.name}
              </Link>
            ),
          },
          { key: "category", header: "Category", cell: (r) => CATEGORY_NAMES[r.category] },
          { key: "guests", header: "Guests", numeric: true, cell: (r) => r.guests },
          { key: "price", header: "Base price", numeric: true, cell: (r) => (r.pricePaise === null ? "On request" : formatINR(r.pricePaise)) },
          {
            key: "marks",
            header: "Marks",
            cell: (r) =>
              r.belowCost || r.featured ? (
                <span className="inline-flex flex-wrap gap-1.5">
                  {r.belowCost ? <StatusPill tone="danger">Below cost</StatusPill> : null}
                  {r.featured ? <Badge>Featured</Badge> : null}
                </span>
              ) : (
                "None"
              ),
          },
          { key: "status", header: "Status", cell: (r) => <PackageStatusPill status={r.status} /> },
        ]}
      />
    </>
  );
}
