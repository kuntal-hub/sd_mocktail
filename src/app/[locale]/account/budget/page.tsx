import type { Metadata } from "next";
import { ChevronRightIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { formatINR } from "@/core/money";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { listPlanDrafts } from "@/modules/events/queries";
import { WaitingDrafts } from "@/modules/menus/components/waiting-drafts";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("event.planner");
  return { title: t("title") };
}

/** Which event the budget is for (CUS-05). A budget always belongs to an event, never to nothing. */
export default async function BudgetPage() {
  const customer = await customerPage();
  const [t, event, price, locale, all] = await Promise.all([
    getTranslations("event.planner"),
    getTranslations("event"),
    getTranslations("ui.price"),
    getLocale(),
    listPlanDrafts(customer),
  ]);
  const plans = all.filter((p) => p.kind === "wizard");
  const add = (
    <Button asChild variant={plans.length > 0 ? "secondary" : "primary"}>
      <Link href="/build/event">{t("start")}</Link>
    </Button>
  );
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} actions={plans.length > 0 ? add : null} />
      <WaitingDrafts />
      {plans.length === 0 ? (
        <EmptyState title={t("emptyTitle")} description={t("emptyBody")} action={add} />
      ) : (
        <ul className="divide-y divide-line border-y border-line" lang={locale}>
          {plans.map((plan) => (
            <li key={plan.id}>
              <Link href={`/account/budget/${plan.id}`} className="group flex items-center gap-4 py-4">
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-h4 text-forest group-hover:underline group-hover:underline-offset-4">{plan.name || event("unnamed")}</span>
                  <span className="mt-1 flex flex-wrap gap-x-6 text-charcoal-muted">
                    <span>{plan.budgetPaise === null ? t("noBudget") : t("budgetIs", { amount: formatINR(plan.budgetPaise) })}</span>
                    <span>{t("estimateIs", { amount: plan.price?.totalPaise == null ? price("lineOnRequest") : formatINR(plan.price.totalPaise) })}</span>
                  </span>
                </span>
                <ChevronRightIcon className="size-5 shrink-0 text-charcoal-muted" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}