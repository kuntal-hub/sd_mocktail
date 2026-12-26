"use client";

import { useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { BUDGET_MODES, type BudgetMode, budgetLimit, type EventBudget, MAX_BUDGET_PAISE } from "@/core/event-budget";
import { formatINR } from "@/core/money";
import { NO_BUDGET } from "@/modules/menus/draft";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";

/** What the customer wants to spend (BME-03): an amount, a range, or so much for each guest. */
export function BudgetFields() {
  const t = useTranslations("event.budget");
  const { draft, edit } = useBuilder();
  const { budget, guests } = draft;
  const change = (part: Partial<EventBudget>) => edit((d) => ({ budget: { ...d.budget, ...part } }));
  const amount = (paise: number | null) => (paise === null ? null : Math.min(paise, MAX_BUDGET_PAISE));
  const total = budget.mode === "per_person" ? budgetLimit(budget, guests) : null;
  const upsideDown = budget.mode === "range" && budget.minPaise !== null && budget.maxPaise !== null && budget.minPaise > budget.maxPaise;
  return (
    <div className="flex flex-col gap-5">
      <RadioGroup
        aria-label={t("title")}
        value={budget.mode || "none"}
        onValueChange={(mode) => (mode === "none" ? change(NO_BUDGET) : change({ mode: mode as BudgetMode, minPaise: null }))}
        className="grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]"
      >
        {[...BUDGET_MODES.filter(Boolean), "none" as const].map((mode) => (
          <label
            key={mode}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-crisp border border-line-strong px-4 py-3 hover:border-forest has-data-[state=checked]:border-forest has-data-[state=checked]:bg-ivory-deep"
          >
            <RadioGroupItem value={mode} />
            <span className="font-medium">{t(`modes.${mode as Exclude<BudgetMode, "">}`)}</span>
          </label>
        ))}
      </RadioGroup>
      {budget.mode === "" ? null : (
        <>
          <div className="grid max-w-xl gap-4 sm:grid-cols-2">
            {budget.mode === "range" ? (
              <Field label={t("from")}>
                <MoneyInput value={budget.minPaise} onValueChange={(paise) => change({ minPaise: amount(paise) })} />
              </Field>
            ) : null}
            <Field
              label={t(budget.mode === "range" ? "to" : budget.mode === "per_person" ? "each" : "amount")}
              help={total === null ? undefined : t("total", { amount: formatINR(total), count: guests })}
              error={upsideDown ? t("order") : undefined}
            >
              <MoneyInput value={budget.maxPaise} onValueChange={(paise) => change({ maxPaise: amount(paise) })} />
            </Field>
          </div>
          <div className="flex items-start gap-3">
            <Checkbox id="budget-strict" className="mt-1" checked={budget.strict} onCheckedChange={(on) => change({ strict: on === true })} />
            <label htmlFor="budget-strict" className="max-w-measure">
              <span className="block font-medium">{t("strict")}</span>
              <span className="text-small text-charcoal-muted">{t("strictHelp")}</span>
            </label>
          </div>
        </>
      )}
    </div>
  );
}
