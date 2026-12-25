import type { Metadata } from "next";
import Link from "next/link";
import { ViewTabs } from "@/components/admin/view-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { ownerPage } from "@/lib/auth/page-guards";
import { listMenuTemplates } from "@/modules/menus/admin-queries";
import { MENU_STATUS_LABELS, MenuStatusPill } from "@/modules/menus/components/admin/menu-status";
import { MENU_STATUSES } from "@/modules/menus/constants";

export const metadata: Metadata = { title: "Menu Builder" };
export const instant = false;

const PATH = "/admin/menus";

export default async function MenusPage({ searchParams }: PageProps<"/admin/menus">) {
  const owner = await ownerPage();
  const { status: wanted } = await searchParams;
  const status = MENU_STATUSES.find((s) => s === wanted) ?? null;
  const rows = await listMenuTemplates(owner, status);
  const add = (
    <Button asChild>
      <Link href={`${PATH}/new`}>Add menu</Link>
    </Button>
  );
  return (
    <>
      <PageHeader title="Menu Builder" description="Ready menus that customers can start from and change." actions={add} />
      <ViewTabs
        label="Menu lists"
        current={status ?? "all"}
        tabs={[
          { key: "all", label: "All", href: PATH },
          ...MENU_STATUSES.map((s) => ({ key: s, label: MENU_STATUS_LABELS[s], href: `${PATH}?status=${s}` })),
        ]}
      />
      <ResponsiveTable
        caption="Menus"
        rows={rows}
        rowKey={(r) => r.id}
        empty={<EmptyState title="No menus here" />}
        columns={[
          {
            key: "name",
            header: "Menu",
            primary: true,
            cell: (r) => (
              <Link href={`${PATH}/${r.id}`} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
                {r.name}
              </Link>
            ),
          },
          { key: "places", header: "Places", numeric: true, cell: (r) => r.places },
          { key: "guests", header: "Suggested guests", numeric: true, cell: (r) => r.guests ?? "Any" },
          {
            key: "marks",
            header: "Marks",
            cell: (r) =>
              r.featured || r.isSample ? (
                <span className="inline-flex flex-wrap gap-1.5">
                  {r.featured ? <Badge>Featured</Badge> : null}
                  {r.isSample ? <Badge>Sample</Badge> : null}
                </span>
              ) : (
                "None"
              ),
          },
          { key: "status", header: "Status", cell: (r) => <MenuStatusPill status={r.status} /> },
        ]}
      />
    </>
  );
}
