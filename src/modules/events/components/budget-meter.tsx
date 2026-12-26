"use client";

import { useLocale, useTranslations } from "next-intl";
import { compareBudget } from "@/core/event-budget";
import { formatINR } from "@/core/money";
import { cn } from "@/lib/utils";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { undecided } from "../wizard";

/** The names of what is wanted but not chosen yet. */
export function useUndecided(): string[] {
  const locale = useLocale() as "en" | "bn";
  const { draft, setup } = useBuilder();
  const { categories, services } = setup.choices!;
  return undecided(draft, categories, services).map((id) => categories.find((c) => c.id === id)!.name[locale]);
}

/** The estimate beside the customer's budget (BME-03), and what the estimate does not hold yet. */
export function BudgetMeter({ className }: { className?: string }) {
  const t = useTranslations("event.meter");
  const { draft, result } = useBuilder();
  const open = useUndecided();
  const answer = compareBudget(draft.budget, draft.guests, result, open.length > 0);
  if (answer.state === "none" && open.length === 0) return null;
  return (
    <div className={cn("flex flex-col gap-2", className)} data-testid="budget-meter" data-state={answer.state}>
      {answer.state === "none" ? null : (
        <>
          <p className="flex justify-between gap-4 text-small">
            <span className="text-charcoal-muted">{t(draft.budget.strict ? "strict" : "budget")}</span>
            <span className="font-medium tabular-nums">{formatINR(answer.limit)}</span>
          </p>
          <Bar share={(answer.state === "over" ? answer.limit + answer.over : answer.state === "open" ? answer.known : answer.limit - answer.left) / answer.limit} over={answer.state === "over"} />
          <p
            role="status"
            className={cn(
              "font-medium",
              answer.state === "over" ? (draft.budget.strict ? "text-danger" : "text-warning") : answer.state === "within" ? "text-success" : "text-charcoal",
            )}
          >
            {answer.state === "over"
              ? t(draft.budget.strict ? "overStrict" : "over", { amount: formatINR(answer.over) })
              : answer.state === "within"
                ? t("within", { amount: formatINR(answer.left) })
                : t("open")}
          </p>
        </>
      )}
      {open.length > 0 ? <p className="text-small text-charcoal-muted">{t("notIncluded", { names: open.join(", ") })}</p> : null}
    </div>
  );
}

function Bar({ share, over }: { share: number; over: boolean }) {
  return (
    <span className="relative block h-2 overflow-hidden rounded-pill bg-ivory-deep" aria-hidden="true">
      <span
        className={cn("absolute inset-0 origin-left rounded-pill transition-transform duration-480 ease-pour", over ? "bg-danger" : "bg-forest")}
        style={{ transform: `scaleX(${Math.min(1, Math.max(0, share))})` }}
      />
    </span>
  );
}
