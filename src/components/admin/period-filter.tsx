"use client";

import Form from "next/form";
import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { Button } from "@/components/ui/button";
import { DateRangePicker, type LocalDateRange } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import type { Period, PeriodPreset } from "@/core/finance";
import { ViewTabs } from "./view-tabs";

const PRESET_LABELS: Record<PeriodPreset, string> = {
  month: "This month",
  last_month: "Last month",
  year: "This year",
  all: "All time",
};

/**
 * Chooses the days a money list covers, and one more filter if the list has one. Everything is in the
 * address bar, so a view can be kept and the export gets exactly the same rows.
 */
export function PeriodFilter({
  path,
  preset,
  period,
  choice,
}: {
  path: string;
  /** null while the owner's own days are shown */
  preset: PeriodPreset | null;
  period: Period;
  choice?: { name: string; label: string; all: string; value: string; options: { value: string; label: string }[] };
}) {
  const [range, setRange] = React.useState<LocalDateRange>(preset ? { from: null, to: null } : period);
  const [chosen, setChosen] = React.useState(choice?.value ?? "");
  const keep = choice?.value ? { [choice.name]: choice.value } : {};
  return (
    <>
      <ViewTabs
        label="Period"
        current={preset ?? "custom"}
        tabs={(Object.keys(PRESET_LABELS) as PeriodPreset[]).map((key) => ({
          key,
          label: PRESET_LABELS[key],
          href: `${path}?${new URLSearchParams({ period: key, ...keep })}`,
        }))}
      />
      <Form action={path} className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end">
        {range.from ? (
          <>
            <input type="hidden" name="from" value={range.from} />
            <input type="hidden" name="to" value={range.to ?? range.from} />
          </>
        ) : (
          <input type="hidden" name="period" value={preset ?? "month"} />
        )}
        <Field label="Your own dates" className="sm:w-72">
          <DateRangePicker value={range} onValueChange={setRange} placeholder="Choose first and last day" />
        </Field>
        {choice ? (
          <Field label={choice.label} className="sm:w-56">
            <ChoiceSelect
              value={chosen}
              onValueChange={setChosen}
              options={[{ value: "", label: choice.all }, ...choice.options]}
            />
          </Field>
        ) : null}
        {choice && chosen ? <input type="hidden" name={choice.name} value={chosen} /> : null}
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </Form>
    </>
  );
}
