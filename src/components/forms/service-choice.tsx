"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { SERVICE_KEYS, type ServiceKey } from "@/core/service-types";

/** The 12 fixed services as checkboxes (SRV-01). */
export function ServiceChoice({
  value,
  onChange,
  error,
  legend,
}: {
  value: ServiceKey[];
  onChange: (value: ServiceKey[]) => void;
  error?: string;
  /** the default speaks to the vendor ("you"); the owner's form says "they" */
  legend?: string;
}) {
  const t = useTranslations("auth");
  const base = React.useId();
  return (
    <fieldset aria-describedby={error ? `${base}-error` : undefined} className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-body font-medium">{legend ?? t("fields.services")}</legend>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {SERVICE_KEYS.map((key) => {
          const id = `${base}-${key}`;
          return (
            <div key={key} className="flex min-h-11 items-center gap-3">
              <Checkbox
                id={id}
                checked={value.includes(key)}
                onCheckedChange={(on) => onChange(on === true ? [...value, key] : value.filter((k) => k !== key))}
              />
              <label htmlFor={id}>{t(`services.${key}`)}</label>
            </div>
          );
        })}
      </div>
      {error ? (
        <p id={`${base}-error`} role="alert" className="text-small font-medium text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
