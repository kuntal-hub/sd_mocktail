"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

/** Each language is written in its own script, so people find theirs whatever the page language is. */
const NAMES = { en: "English", bn: "বাংলা" } as const;

export function LanguageChoice({ value, onChange }: { value: "en" | "bn"; onChange: (value: "en" | "bn") => void }) {
  const t = useTranslations("account.details");
  const id = React.useId();
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend id={`${id}-legend`} className="mb-1.5 text-body font-medium">
        {t("language")}
      </legend>
      <RadioGroup
        value={value}
        onValueChange={(v) => onChange(v as "en" | "bn")}
        aria-labelledby={`${id}-legend`}
        className="flex flex-wrap gap-6"
      >
        {(["en", "bn"] as const).map((locale) => (
          <div key={locale} className="flex min-h-11 items-center gap-3">
            <RadioGroupItem id={`${id}-${locale}`} value={locale} />
            <label htmlFor={`${id}-${locale}`} lang={locale}>
              {NAMES[locale]}
            </label>
          </div>
        ))}
      </RadioGroup>
      <p className="text-small text-charcoal-muted">{t("languageHelp")}</p>
    </fieldset>
  );
}
