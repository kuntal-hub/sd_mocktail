"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { compareBudget } from "@/core/event-budget";
import { formatINR } from "@/core/money";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { PlanCard, useServiceName } from "@/modules/menus/components/builder/plan-parts";
import { type Change, suggestCombination, suggestSavings } from "../optimizer";
import { undecided, withoutService } from "../wizard";

/** More would be a list to study, not a help. */
const SHOWN = 5;

/** Ways to spend less (BME-08): each one priced by the engine, taken with one tap and undone with another. */
export function Savings() {
  const t = useTranslations("event.savings");
  const { draft, edit, config, setup, places, dishInfo, result } = useBuilder();
  const { categories, services } = setup.choices!;
  const isOpen = (d: typeof draft) => undecided(d, categories, services).length > 0;
  const answer = compareBudget(draft.budget, draft.guests, result, isOpen(draft));
  const found = React.useMemo(() => {
    if (answer.state === "within") return null;
    const input = {
      config,
      draft,
      today: setup.today,
      places,
      alternativesOf: (id: string) => dishInfo(id).alternativeIds,
      undecided: (d: typeof draft) => undecided(d, categories, services).length > 0,
      without: (d: typeof draft, id: string) => withoutService(d, id, categories, services),
    };
    return { single: suggestSavings(input).slice(0, SHOWN), together: suggestCombination(input) };
  }, [answer.state, config, draft, setup.today, places, dishInfo, categories, services]);
  if (!found) return null;
  const { single, together } = found;
  if (single.length === 0) {
    return answer.state === "over" ? (
      <PlanCard id="savings" title={t("title")}>
        <p className="max-w-measure">{t("nothing")}</p>
      </PlanCard>
    ) : null;
  }
  return (
    <PlanCard id="savings" title={t("title")} help={t("help")}>
      <div className="flex flex-col gap-5" data-testid="savings">
        {together ? (
          <div className="flex flex-col gap-3 rounded-crisp border border-gold bg-ivory p-4" data-testid="savings-together">
            <h3 className="font-medium">{t("together")}</h3>
            <ul className="list-disc pl-5">
              {together.changes.map((change, i) => (
                <li key={i}>
                  <ChangeText change={change} />
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>
                <span className="block font-medium tabular-nums">{t("less", { amount: formatINR(together.savingPaise) })}</span>
                <span className="text-small text-charcoal-muted">
                  {together.answer.state === "within"
                    ? t("thenWithin", { amount: formatINR(together.answer.left) })
                    : together.answer.state === "over"
                      ? t("thenOver", { amount: formatINR(together.answer.over) })
                      : t("thenOpen")}
                </span>
              </p>
              <Button size="sm" onClick={() => edit(() => together.part, { kind: "saving" })}>
                {t("takeAll")}
              </Button>
            </div>
          </div>
        ) : null}
        <ul className="divide-y divide-line border-y border-line">
          {single.map(({ change, part, savingPaise }) => (
            <li key={JSON.stringify(change)} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <p className="min-w-0 flex-1 basis-56">
                <ChangeText change={change} />
                <span className="block font-medium text-forest tabular-nums">{t("less", { amount: formatINR(savingPaise) })}</span>
              </p>
              <Button size="sm" variant="secondary" onClick={() => edit(() => part, { kind: "saving" })}>
                {t("take")}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </PlanCard>
  );
}

function ChangeText({ change }: { change: Change }) {
  const t = useTranslations("event.savings.changes");
  const types = useTranslations("pricing.cateringTypes");
  const locale = useLocale() as "en" | "bn";
  const { config, draft, dishInfo } = useBuilder();
  const service = useServiceName();
  const dish = (id: string) => dishInfo(id).name[locale] || dishInfo(id).name.en;
  switch (change.kind) {
    case "variant": {
      const rule = config.services[change.serviceId]?.rules.find((r) => r.id === change.ruleId);
      return t("variant", { service: service(change.serviceId), choice: rule?.name[locale] || rule?.name.en || "" });
    }
    case "dish":
      return t("dish", { to: dish(change.to), from: dish(change.from) });
    case "fewerDishes":
      return t("fewerDishes", { count: change.dishIds.length, dishes: change.dishIds.map(dish).join(", ") });
    case "service":
      return t("service", { service: service(change.serviceId) });
    case "cateringType":
      return t("cateringType", { to: types(change.type), from: types(draft.cateringType) });
  }
}