import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { oneParam } from "@/components/admin/list-search";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { listCategoryOptions, listZoneOptions } from "@/modules/catalog/admin-queries";
import { ServiceForm } from "@/modules/catalog/components/admin/service-form";

export const metadata: Metadata = { title: "Add service" };
export const instant = false;

export default async function NewServicePage({ searchParams }: PageProps<"/admin/services/new">) {
  const owner = await ownerPage();
  const wanted = oneParam((await searchParams).category);
  const [categories, zones] = await Promise.all([listCategoryOptions(owner), listZoneOptions(owner)]);
  return (
    <>
      <BackLink href="/admin/services">Services</BackLink>
      <PageHeader title="Add service" description="It starts as a draft. After this you can add pictures and prices, and show it on the website." />
      <ServiceForm
        categories={categories}
        zones={zones}
        service={{
          id: "",
          version: 0,
          categoryId: categories.some((c) => c.id === wanted) ? wanted : "",
          subcategoryId: "",
          nameEn: "",
          nameBn: "",
          descriptionEn: "",
          descriptionBn: "",
          detailsEn: "",
          detailsBn: "",
          availabilityEn: "",
          availabilityBn: "",
          includedItems: [],
          zoneIds: [],
          featured: false,
          popular: false,
          fulfilment: "in_house",
        }}
      />
    </>
  );
}
