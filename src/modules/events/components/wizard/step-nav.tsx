"use client";

import { CheckIcon, ListIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { type StepKey, stepAt, stepNumber, STEPS, visibleSteps } from "../../wizard";

/** Occasion and guests decide everything after them, so they come first (BME-02). */
export const basicsMissing = (draft: { eventTypeId: string; guests: number }) => !draft.eventTypeId || draft.guests <= 0;

/**
 * Where the person is. The address holds the step, so the browser's own back button works; the draft
 * holds it too, so an event opened on another day goes on where it was left.
 */
export function useSteps() {
  const { draft, edit, setup } = useBuilder();
  const asked = Number(useSearchParams().get("step"));
  const steps = visibleSteps(draft, setup.choices!.categories);
  const wanted = stepAt(Number.isInteger(asked) && asked > 0 ? asked : draft.step);
  // A step that fell away because its service was taken out: the one before it.
  const nearest = steps.filter((s) => stepNumber(s) <= stepNumber(wanted)).at(-1) ?? "details";
  const step: StepKey = basicsMissing(draft) ? "details" : nearest;
  const at = steps.indexOf(step);
  const go = (next: StepKey) => {
    window.history.pushState(null, "", `?step=${stepNumber(next)}`);
    edit((d) => (d.step === stepNumber(next) ? null : { step: stepNumber(next) }));
  };
  return { steps, step, at, go, next: steps[at + 1] ?? null, previous: steps[at - 1] ?? null };
}

/** All steps beside each other on a wide screen; "Step 3 of 8" with a list on a small one. */
export function StepNav({ steps, step, at, go }: Pick<ReturnType<typeof useSteps>, "steps" | "step" | "at" | "go">) {
  const t = useTranslations("event.steps");
  const { draft } = useBuilder();
  const locked = basicsMissing(draft);
  const furthest = Math.max(draft.step, stepNumber(step));
  const item = (key: StepKey, wide: boolean) => {
    const current = key === step;
    const seen = stepNumber(key) < furthest && !current;
    return (
      <button
        type="button"
        disabled={locked && key !== "details"}
        aria-current={current ? "step" : undefined}
        onClick={() => go(key)}
        className={cn(
          "flex min-h-11 items-center gap-2 text-left disabled:cursor-not-allowed disabled:text-charcoal-muted",
          wide ? "w-full border-t-2 pt-2 text-small" : "w-full rounded-crisp px-3 py-2",
          current ? "border-forest font-medium text-forest" : seen ? "border-forest/40" : "border-line-strong",
          !wide && current && "bg-ivory-deep",
          !locked && !current && "hover:text-forest",
        )}
      >
        {seen ? <CheckIcon className="size-4 shrink-0 text-success" aria-hidden="true" /> : null}
        <span className="min-w-0">{t(`names.${key}`)}</span>
      </button>
    );
  };
  return (
    <nav aria-label={t("label")}>
      <div className="flex items-center justify-between gap-3 lg:hidden">
        <div className="min-w-0 flex-1">
          <p className="text-small text-charcoal-muted">{t("position", { number: at + 1, count: steps.length })}</p>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-pill bg-ivory-deep" aria-hidden="true">
            <span className="block h-full origin-left rounded-pill bg-forest transition-transform duration-480 ease-pour" style={{ transform: `scaleX(${(at + 1) / steps.length})` }} />
          </span>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary" size="sm">
              <ListIcon aria-hidden="true" />
              {t("all")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>{t("label")}</DialogTitle>
            <DialogDescription className="sr-only">{t("position", { number: at + 1, count: steps.length })}</DialogDescription>
            <ol className="flex flex-col gap-1">
              {steps.map((key) => (
                <li key={key}>
                  <DialogClose asChild>{item(key, false)}</DialogClose>
                </li>
              ))}
            </ol>
          </DialogContent>
        </Dialog>
      </div>
      <ol className="hidden gap-2 lg:flex">
        {steps.map((key) => (
          <li key={key} className="min-w-0 flex-1">
            {item(key, true)}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export { STEPS };
