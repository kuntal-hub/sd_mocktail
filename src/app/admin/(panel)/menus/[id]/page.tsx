import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BackLink } from "@/components/admin/back-link";
import { ISSUE_TEXT } from "@/components/admin/pricing/issue-text";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { PriceBreakdown } from "@/components/ui/price/price-breakdown";
import { ownerPage } from "@/lib/auth/page-guards";
import { TYPE_NAMES } from "@/modules/catering/names";
import { listDishOptions } from "@/modules/food/admin-queries";
import { getMenuTemplateRecord } from "@/modules/menus/admin-queries";
import { MenuDecisions } from "@/modules/menus/components/admin/menu-decisions";
import { MenuForm } from "@/modules/menus/components/admin/menu-form";
import { MenuStatusPill } from "@/modules/menus/components/admin/menu-status";
import { lineLabel, toPriceView } from "@/modules/pricing/view";

export const metadata: Metadata = { title: "Menu" };
export const instant = false;

export default async function MenuPage({ params }: PageProps<"/admin/menus/[id]">) {
  const owner = await ownerPage();
  const [menu, dishes, t] = await Promise.all([
    getMenuTemplateRecord(owner, (await params).id),
    listDishOptions(owner),
    getTranslations({ locale: "en", namespace: "pricing" }),
  ]);
  if (!menu) notFound();
  const { form, status, estimate } = menu;
  return (
    <>
      <BackLink href="/admin/menus">Menu Builder</BackLink>
      <PageHeader title={form.nameEn} />
      <PanelSection title="Status">
        <div className="flex flex-col gap-4">
          <MenuStatusPill status={status} />
          <MenuDecisions id={form.id} name={form.nameEn} status={status} />
        </div>
      </PanelSection>
      {status === "archived" ? null : (
        <>
          <PanelSection
            title="Price today"
            description={
              form.suggestedCateringType
                ? `${TYPE_NAMES[form.suggestedCateringType]} for ${form.suggestedGuests || "?"} guests, with the saved dishes and your present rates.`
                : undefined
            }
          >
            {!estimate ? (
              <p>Choose a suggested catering type and number of guests below to see the price here.</p>
            ) : estimate.issues.length > 0 ? (
              <ul>
                {estimate.issues.map((issue, i) => (
                  <li key={i}>{ISSUE_TEXT[issue.code]}</li>
                ))}
              </ul>
            ) : (
              <PriceBreakdown
                lines={estimate.lines.map((line) => ({ id: line.id, label: lineLabel(line, "en", t), amount: line.amountPaise }))}
                total={toPriceView(estimate, (line) => lineLabel(line, "en", t))}
              />
            )}
          </PanelSection>
          <MenuForm menu={form} dishes={dishes} />
        </>
      )}
    </>
  );
}
