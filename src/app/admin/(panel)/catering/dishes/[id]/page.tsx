import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { getDishRecord, listDishCategories, listDishOptions } from "@/modules/food/admin-queries";
import { DishArchive, DishPicture } from "@/modules/food/components/admin/dish-decisions";
import { DishForm } from "@/modules/food/components/admin/dish-form";

export const metadata: Metadata = { title: "Dish" };
export const instant = false;

export default async function DishPage({ params }: PageProps<"/admin/catering/dishes/[id]">) {
  const owner = await ownerPage();
  const [dish, categories, options] = await Promise.all([
    getDishRecord(owner, (await params).id),
    listDishCategories(owner),
    listDishOptions(owner),
  ]);
  if (!dish) notFound();
  const { form, archived } = dish;
  return (
    <>
      <BackLink href="/admin/catering/dishes">Dishes</BackLink>
      <PageHeader title={form.nameEn} description={archived ? "Archived. It cannot be put on a menu." : undefined} />
      {archived ? null : (
        <>
          <PanelSection title="Photo">
            <DishPicture dishId={form.id} imageUrl={dish.imageUrl} kind={dish.illustrationKey} />
          </PanelSection>
          <DishForm dish={form} categories={categories.map((c) => ({ id: c.id, nameEn: c.nameEn }))} options={options} />
        </>
      )}
      <PanelSection title={archived ? "Bring back" : "Archive"}>
        <DishArchive id={form.id} name={form.nameEn} archived={archived} />
      </PanelSection>
    </>
  );
}
