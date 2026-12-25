import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { listArchivedCategories, listCategoryTree } from "@/modules/catalog/admin-queries";
import { CategoryTree, RestoreCategory } from "@/modules/catalog/components/admin/category-tree";

export const metadata: Metadata = { title: "Service categories" };
export const instant = false;

export default async function ServiceCategoriesPage() {
  const owner = await ownerPage();
  const [categories, archived] = await Promise.all([listCategoryTree(owner), listArchivedCategories(owner)]);
  return (
    <>
      <PageHeader
        title="Service categories"
        description="The groups your services are in. Customers see them in this order."
        actions={
          <Button asChild>
            <Link href="/admin/service-categories/new">Add category</Link>
          </Button>
        }
      />
      <CategoryTree categories={categories} />
      {archived.length > 0 ? (
        <section className="mt-8">
          <h2 className="font-display text-h4 text-forest">Archived</h2>
          <ul className="mt-3 divide-y divide-line rounded-panel border border-line bg-white">
            {archived.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4 p-4">
                {c.name}
                <RestoreCategory id={c.id} name={c.name} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
