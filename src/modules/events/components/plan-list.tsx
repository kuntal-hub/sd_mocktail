"use client";

import { useLocale, useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { PriceDisplay } from "@/components/ui/price/price-display";
import { formatDate, type LocalDate } from "@/core/dates";
import { Link } from "@/lib/i18n/navigation";
import { useListAction } from "@/modules/menus/components/saved-menus";
import { savedPriceView } from "@/modules/menus/price-view";
import { deletePlanDraftAction } from "../actions";
import { PLAN_PATHS } from "../constants";
import type { PlanRow } from "../queries";

/** Everything a customer has planned and not sent yet. */
export function PlanList({ plans }: { plans: PlanRow[] }) {
  const t = useTranslations("builder");
  const family = useTranslations("family.lists");
  const locale = useLocale() as "en" | "bn";
  const run = useListAction();
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {plans.map((plan) => {
        const name = plan.name || plan.packageName?.[locale] || t(`plans.kinds.${plan.kind}`);
        const href = PLAN_PATHS[plan.kind] + plan.id;
        const facts = [
          plan.packageName ? t("plans.fromPackage", { name: plan.packageName[locale] }) : t(`plans.kinds.${plan.kind}`),
          plan.guests ? t("preview.guests", { count: plan.guests }) : t("list.noGuests"),
          ...(plan.eventDate ? [formatDate(plan.eventDate as LocalDate, locale)] : []),
        ];
        return (
          <li key={plan.id} className="flex flex-col gap-4 rounded-panel border border-line bg-white p-5">
            <div>
              <h3 className="font-display text-h4 text-forest">
                <Link href={href} className="underline-offset-4 hover:underline">
                  {name}
                </Link>
              </h3>
              <p className="text-small text-charcoal-muted">{facts.join(" · ")}</p>
              <p className="text-small text-charcoal-muted">{t("list.changed", { date: formatDate(new Date(plan.changedAt), locale) })}</p>
            </div>
            {plan.price ? <PriceDisplay price={savedPriceView(plan.price)} /> : <p className="text-charcoal-muted">{t("list.incomplete")}</p>}
            <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <Button asChild size="sm">
                <Link href={href} aria-label={`${t("list.open")}: ${name}`}>
                  {t("list.open")}
                </Link>
              </Button>
              <Button asChild variant="quiet" size="sm" className="px-2.5">
                <Link href={`/account/events/${plan.id}`} aria-label={family("openNamed", { name })}>
                  {family("open")}
                </Link>
              </Button>
              <Button asChild variant="quiet" size="sm" className="px-2.5">
                <Link href={`/account/events/${plan.id}/share`} aria-label={`${t("share.button")}: ${name}`}>
                  {t("share.button")}
                </Link>
              </Button>
              <ConfirmDialog
                title={t("list.deleteTitle", { name })}
                description={t("list.deleteBody")}
                confirmLabel={t("list.delete")}
                destructive
                trigger={
                  <Button variant="quiet" size="sm" className="px-2.5 text-danger">
                    {t("list.delete")}
                  </Button>
                }
                onConfirm={() => run(deletePlanDraftAction(plan.id), t("plans.deleted"))}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
