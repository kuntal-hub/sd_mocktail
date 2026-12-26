"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { TimePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { DayAnswer } from "@/core/availability";
import { eventWindow } from "@/core/dates";
import { useBuilder } from "@/modules/menus/components/builder/builder-context";
import { Notice } from "@/modules/menus/components/builder/save-control";
import { checkDayAction } from "../actions";

/** Where the event is: the venue by its name, and the area or address. */
export function PlaceFields() {
  const t = useTranslations("event.details");
  const { draft, edit } = useBuilder();
  return (
    <>
      <Field label={t("venue")} optional>
        <Input maxLength={100} value={draft.venue} onChange={(e) => edit(() => ({ venue: e.target.value }))} />
      </Field>
      <Field label={t("place")} help={t("placeHelp")}>
        <Input maxLength={100} value={draft.place} autoComplete="off" onChange={(e) => edit(() => ({ place: e.target.value }))} />
      </Field>
    </>
  );
}

export function TimeFields() {
  const t = useTranslations("event.details");
  const { draft, edit } = useBuilder();
  const { startTime, endTime } = draft;
  const long = startTime && endTime ? eventWindow({ eventDate: draft.eventDate || "2026-01-01", startTime, endTime }) : null;
  const words = long && t("lasts", { hours: Math.floor(long.durationMinutes / 60), minutes: long.durationMinutes % 60 });
  return (
    <>
      <Field label={t("startTime")} optional>
        <TimePicker value={startTime || null} onValueChange={(time) => edit(() => ({ startTime: time ?? "" }))} />
      </Field>
      <Field label={t("endTime")} optional help={long ? `${words}${long.overnight ? ` ${t("overnight")}` : ""}` : undefined}>
        <TimePicker value={endTime || null} onValueChange={(time) => edit(() => ({ endTime: time ?? "" }))} />
      </Field>
    </>
  );
}

export function SettingFields() {
  const t = useTranslations("event.details");
  const { draft, edit } = useBuilder();
  const notChosen = { value: "", label: t("notChosen") };
  return (
    <>
      <Field label={t("setting")} optional>
        <ChoiceSelect
          value={draft.setting}
          onValueChange={(v) => edit(() => ({ setting: v as typeof draft.setting }))}
          options={[notChosen, ...(["indoor", "outdoor", "both"] as const).map((value) => ({ value, label: t(`settings.${value}`) }))]}
        />
      </Field>
      <Field label={t("diet")} optional>
        <ChoiceSelect
          value={draft.diet}
          onValueChange={(v) => edit(() => ({ diet: v as typeof draft.diet }))}
          options={[notChosen, ...(["veg", "nonveg", "both"] as const).map((value) => ({ value, label: t(`diets.${value}`) }))]}
        />
      </Field>
    </>
  );
}

/** What we can already say about the chosen day (BME-05). It never gives a reason, and never stops the request. */
export function DayNotice() {
  const t = useTranslations("event.day");
  const { draft } = useBuilder();
  const day = draft.eventDate;
  const [known, setKnown] = React.useState<{ day: string; answer: DayAnswer } | null>(null);
  React.useEffect(() => {
    if (!day) return;
    let current = true;
    void checkDayAction(day)
      .then((result) => {
        if (current && result.ok) setKnown({ day, answer: result.data });
      })
      .catch(() => undefined); // without a connection there is simply no answer yet; sending checks again
    return () => {
      current = false;
    };
  }, [day]);
  if (!known || known.day !== day || known.answer === "open") return null;
  return <Notice tone={known.answer === "ask" ? "info" : "warning"}>{t(known.answer)}</Notice>;
}
