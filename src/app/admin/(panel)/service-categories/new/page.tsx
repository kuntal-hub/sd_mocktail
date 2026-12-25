import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { oneParam } from "@/components/admin/list-search";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { getCategoryRecord } from "@/modules/catalog/admin-queries";
import { CategoryForm } from "@/modules/catalog/components/admin/category-form";

export const metadata: Metadata = { title: "Add category" };
export const instant = false;

/** `?parent=` adds a subcategory to that category. */
export default async function NewCategoryPage({ searchParams }: PageProps<"/admin/service-categories/new">) {
  const owner = await ownerPage();
  const parentId = oneParam((await searchParams).parent);
  const parent = parentId ? await getCategoryRecord(owner, parentId) : null;
  if (parentId && (!parent || parent.parentId)) notFound();
  return (
    <>
      <BackLink href="/admin/service-categories">Service categories</BackLink>
      <PageHeader
        title={parent ? `Add a subcategory to ${parent.nameEn}` : "Add category"}
        description={parent ? "Subcategories split a large category, for example “Stage lighting” inside “Lighting”." : undefined}
      />
      <CategoryForm
        category={{ id: "", parentId, version: 0, nameEn: "", nameBn: "", summaryEn: "", summaryBn: "", active: true }}
      />
    </>
  );
}
