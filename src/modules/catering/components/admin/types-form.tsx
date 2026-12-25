"use client";

import * as React from "react";
import { CheckField, ChoiceSelect } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { RuleFields } from "@/components/admin/pricing/rule-fields";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import {
  CATERING_TYPES,
  type CateringType,
  COMPONENT_KEYS,
  COMPONENT_MODES,
  type ComponentKey,
  type ComponentMode,
  SERVING_COMPONENTS,
} from "@/core/pricing";
import { type RuleForm, ruleInput } from "@/modules/pricing/rule-input";
import { ruleText } from "@/modules/pricing/rule-text";
import { saveCateringTypesAction } from "../../actions";
import { COMPONENT_NAMES, MODE_NAMES, TYPE_NAMES } from "../../names";
import { type CateringTypesForm as Values, cateringTypesInput } from "../../schema";

const TYPE_HELP: Record<CateringType, string> = {
  FOOD_ONLY: "You bring the food. The customer serves it.",
  SERVING_ONLY: "The customer has the food. Your team serves it.",
  FOOD_SERVING: "You bring the food and serve it.",
  COMPLETE: "Everything, from the food to cleaning up.",
};

/** Catering Management: what each type covers, and what the extras cost (§9.3). One save for all types. */
export function CateringTypesForm({ values }: { values: Values }) {
  const [type, setType] = React.useState<CateringType>("FOOD_ONLY");
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: cateringTypesInput,
    values,
    action: saveCateringTypesAction,
  });
  // A mistake in a type that is not on the screen would stop the save without a visible reason.
  const wrong = CATERING_TYPES.filter((t) => form.formState.errors.types?.[t]);
  const enabled = bind(`types.${type}.enabled`);
  const serving = bind(`types.${type}.servingMode`);
  const separate = type === "FOOD_SERVING" && serving.value === "separate";
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <SegmentedControl aria-label="Catering type" value={type} onValueChange={(v) => setType(v as CateringType)} className="self-start">
        {CATERING_TYPES.map((t) => (
          <SegmentedControlItem key={t} value={t}>
            {TYPE_NAMES[t]}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <section aria-label={TYPE_NAMES[type]} className="flex flex-col gap-6 rounded-panel border border-line bg-white p-4 md:p-6">
        <div>
          <h2 className="font-display text-h4 text-forest">{TYPE_NAMES[type]}</h2>
          <p className="text-charcoal-muted">{TYPE_HELP[type]}</p>
        </div>
        <CheckField label="Offer this type" help="Without the tick, customers cannot choose it." {...enabled} />
        {type === "FOOD_SERVING" ? (
          <Field
            label="How is serving charged?"
            help="“On its own” uses the price of “Serving staff” below, as a separate line in the estimate."
            className="max-w-md"
          >
            <ChoiceSelect
              {...serving}
              choices={[
                { value: "included", label: "Inside the plate rate" },
                { value: "separate", label: "On its own" },
              ]}
            />
          </Field>
        ) : null}
        <div>
          <h3 className="font-medium">What it covers</h3>
          <p className="mb-2 max-w-measure text-small text-charcoal-muted">
            “Included” is covered by the plate rate and costs nothing extra. An “Optional extra” can be added by the customer, for the
            price you set here.
          </p>
          <ul className="divide-y divide-line border-y border-line">
            {COMPONENT_KEYS.map((key) => (
              <ComponentRow
                key={`${type} ${key}`}
                name={COMPONENT_NAMES[key]}
                modes={modesFor(type, key)}
                needsPrice={separate && key === "serving_staff"}
                mode={bind(`types.${type}.components.${key}.mode`)}
                rule={bind(`types.${type}.components.${key}.rule`)}
                errorFor={(path) => errorFor(`types.${type}.components.${key}.rule.${path}` as "types.COMPLETE")}
                note={key === "transport" ? "When the event is in one of your areas, the price of that area is used instead." : undefined}
              />
            ))}
          </ul>
        </div>
      </section>
      <FormEnd
        label="Save catering types"
        savedText="Saved. New estimates use it from now on; old quotations keep their prices."
        {...state}
        formError={
          state.formError ?? (wrong.length > 0 ? `Not saved yet. Look at: ${wrong.map((t) => TYPE_NAMES[t]).join(", ")}.` : null)
        }
      />
    </form>
  );
}

/** Food Only can never contain serving; the customer may only add it (§9.3). */
const modesFor = (type: CateringType, key: ComponentKey): readonly ComponentMode[] =>
  type === "FOOD_ONLY" && SERVING_COMPONENTS.includes(key) ? COMPONENT_MODES.filter((m) => m !== "included") : COMPONENT_MODES;

function ComponentRow({
  name,
  modes,
  needsPrice,
  mode,
  rule,
  errorFor,
  note,
}: {
  name: string;
  modes: readonly ComponentMode[];
  needsPrice: boolean;
  mode: { value: ComponentMode; onValueChange: (value: ComponentMode) => void };
  rule: { value: RuleForm; onValueChange: (value: RuleForm) => void };
  errorFor: (path: string) => string | undefined;
  note?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  const parsed = ruleInput.safeParse(rule.value);
  const priced = mode.value === "optional" || needsPrice;
  const shown = priced && (open || !parsed.success);
  return (
    <li className="py-3">
      <div className="grid gap-x-4 gap-y-2 md:grid-cols-[1fr_12rem_1fr] md:items-center">
        <h4 id={`${id}-name`} className="font-medium">
          {name}
        </h4>
        {needsPrice ? (
          <span>Charged on its own</span>
        ) : (
          <ChoiceSelect
            aria-labelledby={`${id}-name`}
            value={mode.value}
            onValueChange={mode.onValueChange}
            choices={modes.map((m) => ({ value: m, label: MODE_NAMES[m] }))}
          />
        )}
        {priced ? (
          <div className="flex items-center justify-between gap-3 md:justify-end">
            <span className="text-charcoal-muted">{parsed.success ? ruleText(parsed.data) : "Needs another look"}</span>
            <Button
              type="button"
              variant="quiet"
              className="px-2"
              aria-expanded={shown}
              aria-controls={`${id}-price`}
              aria-label={`${shown ? "Close" : "Set"} the price of ${name}`}
              onClick={() => setOpen(!shown)}
            >
              {shown ? "Close" : "Set price"}
            </Button>
          </div>
        ) : null}
      </div>
      <div id={`${id}-price`}>
        {shown ? (
          <div className="mt-3 max-w-xl rounded-panel bg-ivory p-4">
            <RuleFields value={rule.value} onValueChange={rule.onValueChange} errorFor={errorFor} />
            {note ? <p className="mt-4 text-small text-charcoal-muted">{note}</p> : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}
