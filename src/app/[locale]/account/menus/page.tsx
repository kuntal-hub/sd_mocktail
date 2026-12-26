import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { PlanList } from "@/modules/events/components/plan-list";
import { listPlanDrafts } from "@/modules/events/queries";
import { SavedMenus } from "@/modules/menus/components/saved-menus";
import { WaitingDrafts } from "@/modules/menus/components/waiting-drafts";
import { listSavedMenus } from "@/modules/menus/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builder.list");
  return { title: t("title") };
}

/** The customer's saved menus (MB-06, CUS-11). */
export default async function MenusPage() {
  const customer = await customerPage();
  const [t, plan, menus, plans] = await Promise.all([
    getTranslations("builder.list"),
    getTranslations("builder.plans"),
    listSavedMenus(customer),
    listPlanDrafts(customer),
  ]);
  const add = (
    <Button asChild>
      <Link href="/build/menu">{t("new")}</Link>
    </Button>
  );
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} actions={menus.length > 0 ? add : null} />
      <WaitingDrafts />
      {menus.length === 0 ? <EmptyState title={t("emptyTitle")} description={t("emptyBody")} action={add} /> : <SavedMenus menus={menus} />}
      {plans.length > 0 ? (
        <section className="mt-12 border-t border-line pt-8">
          <h2 className="font-display text-h3 text-forest">{plan("title")}</h2>
          <p className="mb-5 max-w-measure text-charcoal-muted">{plan("description")}</p>
          <PlanList plans={plans} />
        </section>
      ) : null}
    </>
  );
}
