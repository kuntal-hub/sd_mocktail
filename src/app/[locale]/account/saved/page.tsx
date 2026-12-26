import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { ConceptList } from "@/modules/concepts/components/concept-list";
import { listConcepts } from "@/modules/concepts/queries";
import { DesignList } from "@/modules/designs/components/design-list";
import { designEditorPath } from "@/modules/designs/paths";
import { listDesigns } from "@/modules/designs/queries";
import { cardDictionary, designName, lookOf } from "@/modules/designs/texts";
import { PlanList } from "@/modules/events/components/plan-list";
import { listPlanDrafts } from "@/modules/events/queries";
import { SavedMenus } from "@/modules/menus/components/saved-menus";
import { WaitingDrafts } from "@/modules/menus/components/waiting-drafts";
import { listSavedMenus } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.savedItems");
  return { title: t("title") };
}

/** Everything saved, in one place (CUS-11): events, packages, menus, looks and cards. Only parts that hold something. */
export default async function SavedPage() {
  const customer = await customerPage();
  const [t, current, plans, menus, designs, dictionary, looks] = await Promise.all([
    getTranslations("account.savedItems"),
    getLocale(),
    listPlanDrafts(customer),
    listSavedMenus(customer),
    listDesigns(customer, customer.customerId),
    cardDictionary(),
    listConcepts(customer),
  ]);
  const locale = current === "bn" ? "bn" : "en";
  const events = plans.filter((p) => p.kind !== "package");
  const packages = plans.filter((p) => p.kind === "package");
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <WaitingDrafts />
      {plans.length + menus.length + designs.length + looks.length === 0 ? (
        <EmptyState
          title={t("emptyTitle")}
          description={t("emptyBody")}
          action={
            <Button asChild>
              <Link href="/build/event">{t("start")}</Link>
            </Button>
          }
        />
      ) : null}
      {events.length > 0 ? (
        <Part title={t("events")}>
          <PlanList plans={events} />
        </Part>
      ) : null}
      {packages.length > 0 ? (
        <Part title={t("packages")}>
          <PlanList plans={packages} />
        </Part>
      ) : null}
      {menus.length > 0 ? (
        <Part title={t("menus")}>
          <SavedMenus menus={menus} />
        </Part>
      ) : null}
      {looks.length > 0 ? (
        <Part title={t("looks")}>
          <ConceptList items={looks} />
        </Part>
      ) : null}
      {designs.length > 0 ? (
        <Part title={t("designs")}>
          <DesignList
            items={designs.map((design) => ({
              id: design.id,
              name: designName(design, locale, dictionary[locale].and),
              href: designEditorPath(design.kind, design.id),
              updatedAt: design.updatedAt,
              look: lookOf(design, dictionary),
            }))}
          />
        </Part>
      ) : null}
    </>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="mb-4 font-display text-h3 text-forest">{title}</h2>
      {children}
    </section>
  );
}