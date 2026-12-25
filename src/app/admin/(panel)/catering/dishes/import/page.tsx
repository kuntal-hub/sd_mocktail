import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { ExportDishes, ImportDishes } from "@/modules/food/components/admin/dish-csv";

export const metadata: Metadata = { title: "Import dishes" };
export const instant = false;

export default async function ImportDishesPage() {
  await ownerPage();
  return (
    <>
      <BackLink href="/admin/catering/dishes">Dishes</BackLink>
      <PageHeader title="Import dishes" description="Add or change many dishes in Excel or Google Sheets, then bring them back here." />
      <PanelSection title="1. Download your list" description="The file has the right columns and all your dishes.">
        <ExportDishes />
      </PanelSection>
      <PanelSection title="2. Change it">
        <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>Keep the first line and the column “code”. The code tells which dish a line is about.</li>
          <li>For a new dish, leave the code empty.</li>
          <li>An empty price means “Price on Request”. Write 0 only when something is included or free.</li>
          <li>A dish you delete from the file stays in your list. Archive it on its own page.</li>
        </ul>
      </PanelSection>
      <PanelSection title="3. Choose the file" description="It is checked first. Nothing is saved until you say so.">
        <ImportDishes />
      </PanelSection>
    </>
  );
}
