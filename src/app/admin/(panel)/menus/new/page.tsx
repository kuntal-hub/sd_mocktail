import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { listDishOptions } from "@/modules/food/admin-queries";
import { MenuForm } from "@/modules/menus/components/admin/menu-form";

export const metadata: Metadata = { title: "Add menu" };
export const instant = false;

export default async function NewMenuPage() {
  const owner = await ownerPage();
  const dishes = await listDishOptions(owner);
  return (
    <>
      <BackLink href="/admin/menus">Menu Builder</BackLink>
      <PageHeader title="Add menu" description="It starts as a draft that only you can see." />
      <MenuForm
        dishes={dishes}
        menu={{
          id: "",
          version: 0,
          nameEn: "",
          nameBn: "",
          descriptionEn: "",
          descriptionBn: "",
          suggestedCateringType: "",
          suggestedGuests: "",
          featured: false,
          sections: [
            { key: "starter", titleEn: "Starter", titleBn: "স্টার্টার", slots: [] },
            { key: "main", titleEn: "Main Course", titleBn: "মূল পর্ব", slots: [] },
          ],
        }}
      />
    </>
  );
}
