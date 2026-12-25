import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { oneParam } from "@/components/admin/list-search";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { listDishCategories, listDishOptions } from "@/modules/food/admin-queries";
import { DishForm } from "@/modules/food/components/admin/dish-form";
import { EMPTY_RULE } from "@/modules/pricing/rule-fields";
import { ruleForm } from "@/modules/pricing/rule-input";

export const metadata: Metadata = { title: "Add dish" };
export const instant = false;

export default async function NewDishPage({ searchParams }: PageProps<"/admin/catering/dishes/new">) {
  const owner = await ownerPage();
  const wanted = oneParam((await searchParams).category);
  const [categories, options] = await Promise.all([listDishCategories(owner), listDishOptions(owner)]);
  return (
    <>
      <BackLink href="/admin/catering/dishes">Dishes</BackLink>
      <PageHeader title="Add dish" description="You can add a photo after this." />
      <DishForm
        categories={categories.map((c) => ({ id: c.id, nameEn: c.nameEn }))}
        options={options}
        dish={{
          id: "",
          version: 0,
          nameEn: "",
          nameBn: "",
          categoryId: categories.some((c) => c.id === wanted) ? wanted : "",
          diet: "veg",
          tier: "normal",
          isLiveCounter: false,
          counterRule: ruleForm(EMPTY_RULE),
          selling: "",
          cost: "",
          surcharge: "",
          descriptionEn: "",
          descriptionBn: "",
          keywords: "",
          alternativeIds: [],
          countsTowardSlab: true,
          available: true,
          active: true,
        }}
      />
    </>
  );
}
