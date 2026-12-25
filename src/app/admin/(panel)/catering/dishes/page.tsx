import type { Metadata } from "next";
import Link from "next/link";
import { CateringTabs } from "@/components/admin/catering-tabs";
import { ListFilter } from "@/components/admin/fields";
import { ListSearch, oneParam } from "@/components/admin/list-search";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/states";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { DISH_VIEWS, type DishView, listDishCategories, listDishes } from "@/modules/food/admin-queries";
import { ExportDishes } from "@/modules/food/components/admin/dish-csv";
import { DishTable } from "@/modules/food/components/admin/dish-table";
import { QuickAdd } from "@/modules/food/components/admin/quick-add";

export const metadata: Metadata = { title: "Dishes" };
export const instant = false;

const PATH = "/admin/catering/dishes";
const VIEW_LABELS: Record<Exclude<DishView, "all">, string> = {
  noprice: "Price missing",
  premium: "Premium",
  counter: "Live counters",
  hidden: "Hidden or not available",
  archived: "Archived",
};

export default async function DishesPage({ searchParams }: PageProps<"/admin/catering/dishes">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const q = oneParam(query.q);
  const category = oneParam(query.category);
  const view = DISH_VIEWS.find((v) => v === query.view) ?? "all";
  const page = pageNumber(query.page);
  const [{ items, total, totalPages }, all] = await Promise.all([
    listDishes(owner, { q, view, categoryId: category, page }),
    listDishCategories(owner),
  ]);
  const categories = all.map((c) => ({ id: c.id, nameEn: c.nameEn }));
  const keep = { ...(q ? { q } : {}), ...(category ? { category } : {}), ...(view === "all" ? {} : { view }) };
  return (
    <>
      <PageHeader
        title="Dishes"
        description="Everything that can be on a menu."
        actions={
          <>
            <Button asChild>
              <Link href={`${PATH}/new${category ? `?category=${category}` : ""}`}>Add dish</Link>
            </Button>
            <ExportDishes />
            <Button asChild variant="secondary">
              <Link href={`${PATH}/import`}>Import a file</Link>
            </Button>
          </>
        }
      />
      <CateringTabs current="dishes" />
      <QuickAdd categories={categories} categoryId={category} key={category} />
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <ListSearch
          className="mb-0 flex-1"
          path={PATH}
          label="Search in English or Bengali"
          value={q}
          keep={{ category, view: view === "all" ? undefined : view }}
        />
        <ListFilter param="category" label="Category" all="Every category" choices={categories.map((c) => ({ value: c.id, label: c.nameEn }))} />
        <ListFilter
          param="view"
          label="Which dishes"
          all="All dishes"
          choices={Object.entries(VIEW_LABELS).map(([value, label]) => ({ value, label }))}
        />
      </div>
      <p role="status" className="mb-3 text-small text-charcoal-muted">
        {total === 1 ? "1 dish" : `${total} dishes`}
      </p>
      <DishTable
        rows={items}
        categories={categories}
        empty={<EmptyState title={q ? `No dish found for “${q}”` : "No dishes here"} />}
      />
      <Pagination
        className="mt-6"
        page={page}
        totalPages={totalPages}
        hrefFor={(p) => `${PATH}?${new URLSearchParams({ ...keep, page: String(p) })}`}
        linkAs={Link}
      />
    </>
  );
}
