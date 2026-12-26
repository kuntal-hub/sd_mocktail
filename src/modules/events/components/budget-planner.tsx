"use client";

import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/ui/money-input";
import { budgetLimit, MAX_BUDGET_PAISE } from "@/core/event-budget";
import { formatINR } from "@/core/money";
import { Link } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import { BuilderProvider, type BuilderSetup, useBuilder } from "@/modules/menus/components/builder/builder-context";
import { BuilderBar, BuilderLoading } from "@/modules/menus/components/builder/builder-frame";
import { UndoLine } from "@/modules/menus/components/builder/menu-editor";
import { PlanCard, useServiceName } from "@/modules/menus/components/builder/plan-parts";
import { Notices } from "@/modules/menus/components/builder/save-control";
import { saveEventPlanAction } from "../actions";
import { allocate, divide } from "../division";
import { stepNumber } from "../wizard";
import { BudgetFields } from "./budget-fields";
import { BudgetMeter } from "./budget-meter";
import { Savings } from "./savings";

/** The budget planner (CUS-05): the same plan as in the event builder, seen from the money side. */
export function BudgetPlanner({ setup }: { setup: BuilderSetup }) {
  const t = useTranslations("builder");
  return (
    <BuilderProvider setup={setup} save={saveEventPlanAction} loading={<BuilderLoading label={t("loading")} />}>
      <Screen />
    </BuilderProvider>
  );
}

function Screen() {
  const t = useTranslations("event");
  const { draft, setup } = useBuilder();
  const serviceName = useServiceName();
  return (
    <div className="flex flex-col gap-5">
      <BuilderBar
        title={t("unnamed")}
        nameLabel={t("name")}
        back="/account/budget"
        actions={
          <Button asChild variant="secondary">
            <Link href={{ pathname: `/build/event/${setup.scope}`, query: { step: stepNumber(draft.step > stepNumber("summary") ? "send" : "services") } }} prefetch={false}>
              {t("planner.toPlan")}
            </Link>
          </Button>
        }
      />
      <Notices />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <PlanCard id="budget" title={t("budget.title")} help={t("budget.help")}>
            <BudgetFields />
          </PlanCard>
          <Division />
        </div>
        <div className="flex flex-col gap-4 max-lg:order-first lg:sticky lg:top-6">
          <Estimate />
        </div>
      </div>
      <Savings />
      <UndoLine className="bottom-20 md:max-w-md lg:bottom-4" serviceName={serviceName} />
    </div>
  );
}

function Estimate() {
  const t = useTranslations("event.planner");
  const price = useTranslations("ui.price");
  const { result } = useBuilder();
  const { totalPaise, status } = result;
  return (
    <PlanCard id="estimate" title={t("estimate")}>
      <p className="font-display text-h2 text-forest tabular-nums">
        {totalPaise === null || status === "ON_REQUEST" ? price("lineOnRequest") : formatINR(totalPaise)}
      </p>
      {status === "PARTIAL" ? <p className="text-small text-charcoal-muted">{t("partial")}</p> : null}
      <BudgetMeter className="mt-4" />
    </PlanCard>
  );
}

function Division() {
  const t = useTranslations("event.planner");
  const price = useTranslations("ui.price");
  const locale = useLocale() as "en" | "bn";
  const { draft, edit, result, setup } = useBuilder();
  const { categories, services } = setup.choices!;
  const { rows, plannedPaise, otherPaise } = divide(draft, result.lines, categories, services);
  const limit = budgetLimit(draft.budget, draft.guests);
  const left = limit === null ? null : limit - plannedPaise;
  return (
    <PlanCard id="division" title={t("divide")} help={rows.length > 0 ? t("divideHelp") : undefined}>
      {rows.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <p>{t("noServices")}</p>
          <Button asChild size="sm" variant="secondary">
            <Link href={{ pathname: `/build/event/${setup.scope}`, query: { step: stepNumber("services") } }} prefetch={false}>
              {t("chooseServices")}
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-line border-y border-line">
            {rows.map((row) => {
              const name = categories.find((c) => c.id === row.categoryId)!.name[locale];
              const id = `planned-${row.categoryId}`;
              const difference = row.plannedPaise === null || row.estimatedPaise === null ? null : row.plannedPaise - row.estimatedPaise;
              return (
                <li key={row.categoryId} className="grid items-center gap-x-6 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_11rem_10rem]" data-testid="division-row">
                  <label htmlFor={id} className="font-medium">
                    {name}
                  </label>
                  <MoneyInput
                    id={id}
                    value={row.plannedPaise}
                    onValueChange={(paise) => edit((d) => ({ allocations: allocate(d, row.categoryId, paise === null ? null : Math.min(paise, MAX_BUDGET_PAISE)) }))}
                  />
                  <p className="text-small sm:text-right">
                    <span className="text-charcoal-muted">{t("estimated")} </span>
                    <span className="font-medium tabular-nums">
                      {row.estimatedPaise !== null ? formatINR(row.estimatedPaise) : row.chosen ? price("lineOnRequest") : t("nothingChosen")}
                    </span>
                    {difference === null ? null : (
                      <span className={cn("block tabular-nums", difference < 0 ? "text-warning" : "text-success")}>
                        {difference < 0 ? t("more", { amount: formatINR(-difference) }) : t("left", { amount: formatINR(difference) })}
                      </span>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
          {otherPaise === null || otherPaise !== 0 ? (
            <p className="mt-3 flex justify-between gap-4 text-small">
              <span className="text-charcoal-muted">{t("other")}</span>
              <span className="tabular-nums">{otherPaise === null ? price("lineOnRequest") : formatINR(otherPaise)}</span>
            </p>
          ) : null}
          <p role="status" className={cn("mt-3 font-medium", left !== null && left < 0 && "text-warning")}>
            {left === null
              ? t("dividedNoBudget", { amount: formatINR(plannedPaise) })
              : left < 0
                ? t("dividedTooMuch", { amount: formatINR(-left) })
                : left === 0
                  ? t("dividedAll")
                  : t("dividedLeft", { amount: formatINR(left) })}
          </p>
        </>
      )}
    </PlanCard>
  );
}