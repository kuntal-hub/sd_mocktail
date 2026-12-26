"use client";

import { StarIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { RATINGS } from "@/core/reviews";
import { cn } from "@/lib/utils";

/** One to five stars, as five radio buttons: works with arrow keys and says "4 out of 5". 0 = not chosen. */
export function RatingInput({ label, value, onChange, error }: { label: string; value: number; onChange: (value: number) => void; error?: string }) {
  const t = useTranslations("reviews");
  const id = React.useId();
  return (
    <fieldset className="min-w-0" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="font-medium wrap-anywhere">{label}</legend>
      <div className="-ml-2 flex flex-wrap items-center">
        {RATINGS.map((n) => (
          <label
            key={n}
            className="inline-flex size-11 cursor-pointer items-center justify-center rounded-crisp outline-offset-0 outline-forest has-focus-visible:outline-3"
          >
            <input type="radio" name={id} value={n} checked={value === n} onChange={() => onChange(n)} aria-label={t("outOf", { rating: n })} className="sr-only" />
            <StarIcon aria-hidden="true" strokeWidth={1.5} className={cn("size-7", n <= value ? "fill-gold text-gold-ink" : "text-charcoal-muted")} />
          </label>
        ))}
        {value > 0 ? (
          <span aria-hidden="true" className="ml-2 text-charcoal-muted">
            {t("outOf", { rating: value })}
          </span>
        ) : null}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-small font-medium text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
