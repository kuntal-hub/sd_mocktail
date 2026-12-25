import type { Metadata } from "next";
import { CateringTabs } from "@/components/admin/catering-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { listDishCategories } from "@/modules/food/admin-queries";
import { CategoryDialog, DishCategories } from "@/modules/food/components/admin/dish-categories";

export const metadata: Metadata = { title: "Dish categories" };
export const instant = false;

export default async function DishCategoriesPage() {
  const owner = await ownerPage();
  const categories = await listDishCategories(owner);
  return (
    <>
      <PageHeader title="Dish categories" description="Customers choose their dishes by category, in this order." actions={<CategoryDialog />} />
      <CateringTabs current="categories" />
      <DishCategories categories={categories} />
    </>
  );
}
