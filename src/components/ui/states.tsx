"use client";

import { TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type * as React from "react";
import { AlponaRosette } from "@/components/brand/alpona";
import { cn } from "@/lib/utils";
import { Button } from "./button";

/**
 * EmptyState: an alpona rosette, one sentence and at most one action (DESIGN-SYSTEM §6.1, §8).
 * The empty screen tells people what to do next, not how they should feel.
 */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** a single <Button> or link */
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-4 rounded-panel border border-dashed border-line-strong/60 bg-white px-6 py-10 text-center", className)}>
      <AlponaRosette className="size-20 text-gold-ink" />
      <div className="flex max-w-measure flex-col gap-1">
        <h2 className="font-display text-h4 text-forest">{title}</h2>
        {description ? <p className="text-charcoal-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** ErrorState: what happened and what to do; an optional retry for transient failures. */
export function ErrorState({
  title,
  description,
  onRetry,
  action,
  className,
}: {
  title?: React.ReactNode;
  description: React.ReactNode;
  onRetry?: () => void;
  action?: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("ui");
  return (
    <div role="alert" className={cn("flex flex-col items-start gap-3 rounded-panel border border-danger/30 bg-danger-bg p-5", className)}>
      <div className="flex items-start gap-3">
        <TriangleAlertIcon className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
        <div className="flex flex-col gap-1">
          <h2 className="font-medium text-danger">{title ?? t("error.title")}</h2>
          <p className="text-charcoal">{description}</p>
        </div>
      </div>
      {onRetry || action ? (
        <div className="flex flex-wrap gap-3 pl-8">
          {onRetry ? (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              {t("error.retry")}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
