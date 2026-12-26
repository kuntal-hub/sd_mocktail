"use client";

import { useLocale, useTranslations } from "next-intl";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { Field } from "@/components/ui/field";
import type { ConceptSetting } from "@/core/concepts";
import { cn } from "@/lib/utils";
import { DECOR_AREAS } from "@/modules/themes/constants";
import type { StudioChoices } from "../queries";
import type { ConceptValues } from "../schema";

export interface Basics {
  eventTypeId: string;
  setting: ConceptSetting;
}

export function BasicFields({ choices, value, onChange }: { choices: StudioChoices; value: Basics; onChange: (value: Basics) => void }) {
  const t = useTranslations("studio");
  const locale = useLocale() === "bn" ? "bn" : "en";
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label={t("occasion")} optional>
        <ChoiceSelect
          value={value.eventTypeId}
          onValueChange={(eventTypeId) => onChange({ ...value, eventTypeId })}
          options={[{ value: "", label: t("undecided") }, ...choices.eventTypes.map((e) => ({ value: e.id, label: e.name[locale] }))]}
        />
      </Field>
      <Field label={t("setting")} optional>
        <ChoiceSelect<ConceptSetting>
          value={value.setting}
          onValueChange={(setting) => onChange({ ...value, setting })}
          options={(["", "indoor", "outdoor", "both"] as const).map((s) => ({ value: s, label: t(`settings.${s || "none"}`) }))}
        />
      </Field>
    </div>
  );
}

/** Colours side by side. Their names always stand next to it, so this is only for the eye. */
export function PaletteStrip({ colours, className }: { colours: readonly string[]; className?: string }) {
  return (
    <span className={cn("flex h-6 w-24 shrink-0 overflow-hidden rounded-crisp border border-line", className)} aria-hidden="true">
      {colours.map((hex, i) => (
        <span key={`${hex}${i}`} className="flex-1" style={{ backgroundColor: hex }} />
      ))}
    </span>
  );
}

/** A look with nothing decided. */
export const emptyLook = (over: Partial<ConceptValues> = {}): ConceptValues => ({
  id: "",
  version: 0,
  source: "planner",
  eventTypeId: "",
  themeId: "",
  setting: "",
  name: "",
  story: "",
  palette: [],
  areas: DECOR_AREAS.map((area) => ({ area, text: "" })),
  menuMood: "",
  serviceIds: [],
  ...over,
});
