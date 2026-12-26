"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { formatINR, sum } from "@/core/money";
import type { PriceLine } from "@/core/pricing";
import { hasFood } from "@/modules/menus/draft";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { PlanCard, useServiceName } from "@/modules/menus/components/builder/plan-parts";
import { partOf, type StepKey } from "../../wizard";
import { BudgetMeter } from "../budget-meter";
import { GoneServices } from "../service-checklist";

/** What the lines of one part cost together; null as soon as one of them has no price. */
const together = (lines: PriceLine[]) =>
  lines.length === 0 || lines.some((l) => l.amountPaise === null) ? null : sum(lines.map((l) => l.amountPaise!));

/** The estimate part by part, against the budget (BME-02, step 8), and what could be left out. */
export function PlanSummary({ go }: { go: (step: StepKey) => void }) {
  const t = useTranslations("event.summary");
  const price = useTranslations("ui.price");
  const { draft, edit, result, setup, config } = useBuilder();
  const nameOf = useServiceName();
  const { categories, services } = setup.choices!;
  const ofService = (id: string) => result.lines.filter((l) => l.id.startsWith(`service:${id}`));
  const amount = (lines: PriceLine[]) => {
    const paise = together(lines);
    return <span className="shrink-0 tabular-nums">{paise === null ? price("lineOnRequest") : formatINR(paise)}</span>;
  };
  const food = result.lines.filter((l) => !l.id.startsWith("service:") && !["transport", "discount", "tax", "rounding"].includes(l.kind));
  const stepOf = (serviceId: string): StepKey => {
    const category = categories.find((c) => c.id === services.find((s) => s.id === serviceId)?.categoryId);
    const part = category ? partOf(category) : "extras";
    return part === "catering" ? "extras" : part; // counters are chosen with the add-ons
  };
  const setOptional = (id: string, optional: boolean) =>
    edit((d) => ({ optionalIds: optional ? [...new Set([...d.optionalIds, id])] : d.optionalIds.filter((x) => x !== id) }));
  return (
    <>
      <GoneServices />
      <PlanCard id="against-budget" title={t("budgetTitle")}>
        {draft.budget.mode === "" ? (
          <div className="flex flex-wrap items-center gap-3">
            <p>{t("noBudget")}</p>
            <Button variant="secondary" size="sm" onClick={() => go("budget")}>
              {t("setBudget")}
            </Button>
          </div>
        ) : (
          <BudgetMeter />
        )}
      </PlanCard>
      <PlanCard id="chosen" title={t("chosenTitle")} help={draft.services.length > 0 ? t("chosenHelp") : undefined}>
        {!hasFood(draft) && draft.services.length === 0 ? <p>{t("nothing")}</p> : null}
        <ul className="divide-y divide-line border-y border-line empty:hidden">
          {hasFood(draft) ? (
            <li className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0 font-medium">{t("food")}</span>
              {amount(food)}
            </li>
          ) : null}
          {draft.services.filter((s) => config.services[s.serviceId]).map(({ serviceId }) => {
            const name = nameOf(serviceId);
            return (
              <li key={serviceId} className="flex flex-col gap-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <button type="button" onClick={() => go(stepOf(serviceId))} className="min-h-11 min-w-0 text-left font-medium text-forest underline underline-offset-4">
                    {name}
                  </button>
                  <span className="pt-2.5">{amount(ofService(serviceId))}</span>
                </div>
                <SegmentedControl
                  aria-label={t("need", { name })}
                  value={draft.optionalIds.includes(serviceId) ? "optional" : "needed"}
                  onValueChange={(v) => setOptional(serviceId, v === "optional")}
                  className="self-start"
                >
                  <SegmentedControlItem value="needed" className="min-h-11">
                    {t("needed")}
                  </SegmentedControlItem>
                  <SegmentedControlItem value="optional" className="min-h-11">
                    {t("optional")}
                  </SegmentedControlItem>
                </SegmentedControl>
              </li>
            );
          })}
        </ul>
      </PlanCard>
    </>
  );
}
