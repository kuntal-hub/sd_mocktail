"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CATERING_TYPES, MAX_COUNT } from "@/core/pricing";
import { useBuilder } from "./builder-context";

/** Digits as people type them, Bengali ones included; anything else is left out. */
export const typedNumber = (text: string): string =>
  text
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/\D/g, "")
    .slice(0, 6);

/** A count that may be empty while typing. `value` 0 means "not given". */
export function CountInput({ value, onValueChange, ...field }: { value: number; onValueChange: (value: number) => void } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const [text, setText] = React.useState(value ? String(value) : "");
  // Undo and refresh change the number from outside; the typed text only counts while it agrees.
  const shown = Number(text) === value ? text : value ? String(value) : "";
  return (
    <Input
      inputMode="numeric"
      autoComplete="off"
      value={shown}
      onChange={(e) => {
        const typed = typedNumber(e.target.value);
        setText(typed);
        onValueChange(Math.min(Number(typed), MAX_COUNT));
      }}
      className="tabular-nums"
      {...field}
    />
  );
}

export function GuestsField({ help, error }: { help?: string; error?: string }) {
  const t = useTranslations("builder.basics");
  const { draft, edit, locks } = useBuilder();
  return (
    <Field label={t("guests")} help={help} error={error}>
      <CountInput value={draft.guests} disabled={locks.guests} onValueChange={(guests) => edit(() => ({ guests }))} />
    </Field>
  );
}

/** Only the types the owner offers; a type that is no longer offered stays visible until it is changed. */
export function TypeField() {
  const t = useTranslations("builder.basics");
  const names = useTranslations("pricing.cateringTypes");
  const { draft, edit, config, locks } = useBuilder();
  const types = CATERING_TYPES.filter((type) => config.catering.types[type].enabled || type === draft.cateringType);
  return (
    <Field label={t("type")} help={t(`typeHelp.${draft.cateringType}`)}>
      {locks.cateringType ? (
        <Input readOnly value={names(draft.cateringType)} />
      ) : (
        <ChoiceSelect
          value={draft.cateringType}
          onValueChange={(cateringType) =>
            edit((d) => ({
              cateringType,
              // Extras the new type does not sell separately would only be refused.
              components: d.components.filter((c) => config.catering.types[cateringType].components[c.key].mode === "optional"),
            }))
          }
          options={types.map((value) => ({ value, label: names(value) }))}
        />
      )}
    </Field>
  );
}
