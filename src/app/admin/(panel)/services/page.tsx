import type { Metadata } from "next";
import Link from "next/link";
import { ListFilter, MoveButtons } from "@/components/admin/fields";
import { ListSearch, oneParam } from "@/components/admin/list-search";
import { ViewTabs } from "@/components/admin/view-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatINR } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { moveServiceAction } from "@/modules/catalog/actions";
import { listCategoryOptions, listServices, type ServiceRow } from "@/modules/catalog/admin-queries";
import { SERVICE_STATUS_LABELS, ServiceStatusPill } from "@/modules/catalog/components/admin/service-status";
import { SERVICE_STATUSES } from "@/modules/catalog/constants";

export const metadata: Metadata = { title: "Services" };
export const instant = false;

const PATH = "/admin/services";

export default async function ServicesPage({ searchParams }: PageProps<"/admin/services">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const q = oneParam(query.q);
  const category = oneParam(query.category);
  const status = SERVICE_STATUSES.find((s) => s === query.status) ?? null;
  const [rows, categories] = await Promise.all([
    listServices(owner, { q, status, categoryId: category }),
    listCategoryOptions(owner),
  ]);
  const tab = (s?: string) => {
    const params = new URLSearchParams({ ...(s ? { status: s } : {}), ...(category ? { category } : {}) });
    return params.size > 0 ? `${PATH}?${params}` : PATH;
  };
  const columns: Column<ServiceRow>[] = [
    {
      key: "name",
      header: "Service",
      primary: true,
      cell: (r) => (
        <Link href={`${PATH}/${r.id}`} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
          {r.name}
        </Link>
      ),
    },
    { key: "category", header: "Category", cell: (r) => r.category },
    {
      key: "price",
      header: "Customers see",
      numeric: true,
      cell: (r) => (r.fromPaise === null ? "Price on Request" : `From ${formatINR(r.fromPaise)}`),
    },
    {
      key: "marks",
      header: "Marks",
      cell: (r) =>
        r.featured || r.popular ? (
          <span className="inline-flex flex-wrap gap-1.5">
            {r.featured ? <Badge>Featured</Badge> : null}
            {r.popular ? <Badge>Popular</Badge> : null}
          </span>
        ) : (
          "None"
        ),
    },
    { key: "status", header: "Status", cell: (r) => <ServiceStatusPill status={r.status} /> },
  ];
  // The order only means something inside one category, and only when nothing is left out of the list.
  if (category && !status && !q) {
    columns.push({
      key: "order",
      header: "Order",
      cell: (r) => (
        <MoveButtons id={r.id} name={r.name} first={r.id === rows[0]?.id} last={r.id === rows.at(-1)?.id} action={moveServiceAction} />
      ),
    });
  }
  return (
    <>
      <PageHeader
        title="Services"
        description="What customers can book. Choose a category to change the order of its services."
        actions={
          <Button asChild>
            <Link href={`${PATH}/new${category ? `?category=${category}` : ""}`}>Add service</Link>
          </Button>
        }
      />
      <ViewTabs
        label="Service lists"
        current={status ?? "all"}
        tabs={[
          { key: "all", label: "All", href: tab() },
          ...SERVICE_STATUSES.map((s) => ({ key: s, label: SERVICE_STATUS_LABELS[s], href: tab(s) })),
        ]}
      />
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <ListSearch
          className="mb-0 flex-1"
          path={PATH}
          label="Search by name"
          value={q}
          keep={{ status: status ?? undefined, category }}
        />
        <ListFilter param="category" label="Category" all="Every category" choices={categories.map((c) => ({ value: c.id, label: c.name }))} />
      </div>
      <ResponsiveTable
        caption="Services, by category"
        rows={rows}
        rowKey={(r) => r.id}
        empty={<EmptyState title={q ? `No service found for “${q}”` : "No services here"} />}
        columns={columns}
      />
    </>
  );
}
