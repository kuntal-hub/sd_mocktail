"use client";

import { CheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Wizard steps (DESIGN-SYSTEM §6.1): finished and current steps can be revisited; later steps
 * cannot be skipped to. The progress line grows with a transform (scaleX), which reduced motion
 * turns into an instant change via the global rule in globals.css.
 * Under 640 px only "Step 2 of 5 · Title" shows, so long Bengali labels never squeeze.
 */
export interface Step {
  id: string;
  label: string;
}

export interface StepperProps {
  steps: Step[];
  current: number;
  /** highest step reached so far; steps up to it are clickable */
  reached?: number;
  onStepChange?: (index: number) => void;
  className?: string;
}

export function Stepper({ steps, current, reached = current, onStepChange, className }: StepperProps) {
  const t = useTranslations("ui");
  const progress = steps.length > 1 ? current / (steps.length - 1) : 1;
  const currentStep = steps[current];
  return (
    <nav aria-label={t("steps.progress", { current: current + 1, total: steps.length })} className={className}>
      <p className="text-small text-charcoal-muted sm:hidden">
        <span className="tabular-nums">{t("steps.progress", { current: current + 1, total: steps.length })}</span>
        {currentStep ? <span className="block font-display text-h4 text-forest">{currentStep.label}</span> : null}
      </p>
      <div className="relative mt-3 h-1 rounded-pill bg-ivory-deep sm:hidden" aria-hidden="true">
        <div className="absolute inset-0 origin-left rounded-pill bg-forest transition-transform duration-480 ease-pour" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <ol className="relative hidden items-start sm:flex">
        <span aria-hidden="true" className="absolute top-5 right-[calc(50%/var(--n))] left-[calc(50%/var(--n))] h-0.5 bg-ivory-deep" style={{ "--n": steps.length } as React.CSSProperties}>
          <span className="absolute inset-0 origin-left bg-forest transition-transform duration-480 ease-pour" style={{ transform: `scaleX(${progress})` }} />
        </span>
        {steps.map((step, i) => {
          const done = i < current;
          const isCurrent = i === current;
          const canVisit = i <= reached && !isCurrent && onStepChange;
          const dot = (
            <span
              className={cn(
                "relative z-10 flex size-10 items-center justify-center rounded-full border-2 text-small font-medium tabular-nums transition-colors",
                done && "border-forest bg-forest text-ivory",
                isCurrent && "border-forest bg-white text-forest",
                !done && !isCurrent && "border-line-strong bg-white text-charcoal-muted",
              )}
            >
              {done ? <CheckIcon className="size-5" aria-hidden="true" /> : i + 1}
            </span>
          );
          const label = (
            <span className={cn("mt-2 max-w-[12ch] text-center text-small", isCurrent ? "font-medium text-forest" : "text-charcoal-muted")}>{step.label}</span>
          );
          const status = done ? `, ${t("steps.completed")}` : isCurrent ? `, ${t("steps.current")}` : "";
          return (
            <li key={step.id} className="flex flex-1 flex-col items-center" aria-current={isCurrent ? "step" : undefined}>
              {canVisit ? (
                <button type="button" onClick={() => onStepChange(i)} className="flex flex-col items-center rounded-panel" aria-label={`${step.label}${status}`}>
                  {dot}
                  {label}
                </button>
              ) : (
                <span className="flex flex-col items-center" aria-label={`${step.label}${status}`}>
                  {dot}
                  {label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
