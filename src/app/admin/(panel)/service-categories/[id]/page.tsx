import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { getCategoryRecord } from "@/modules/catalog/admin-queries";
import { ArchiveCategory } from "@/modules/catalog/components/admin/catalog-decisions";
import { CategoryForm } from "@/modules/catalog/components/admin/category-form";

export const metadata: Metadata = { title: "Service category" };
export const instant = false;

export default async function CategoryPage({ params }: PageProps<"/admin/service-categories/[id]">) {
  const owner = await ownerPage();
  const record = await getCategoryRecord(owner, (await params).id);
  if (!record) notFound();
  const { empty, parentName, ...category } = record;
  return (
    <>
      <BackLink href="/admin/service-categories">Service categories</BackLink>
      <PageHeader
        title={category.nameEn}
        description={parentName ? `A subcategory of ${parentName}.` : undefined}
        actions={
          category.parentId ? null : (
            <Button asChild variant="secondary">
              <Link href={`/admin/service-categories/new?parent=${category.id}`}>Add a subcategory</Link>
            </Button>
          )
        }
      />
      <PanelSection title="Name and description">
        <CategoryForm category={category} />
      </PanelSection>
      <PanelSection title="Archive" description="For a category you no longer use.">
        {empty ? (
          <ArchiveCategory id={category.id} name={category.nameEn} />
        ) : (
          <p>
            Something is still in this category. Move its services and archive its subcategories first, or hide the category
            with “Show on the website”.
          </p>
        )}
      </PanelSection>
    </>
  );
}
