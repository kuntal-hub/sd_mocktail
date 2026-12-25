"use client";

import { PlusIcon, XIcon } from "lucide-react";
import * as React from "react";
import { ChoiceSelect, RupeeInput } from "@/components/admin/fields";
import { Button, IconButton } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RULE_TYPES, type RuleType } from "@/core/pricing";
import { type RuleForm, usesMinimumCharge, usesPrice, usesQuantityLimits, usesTiers } from "@/modules/pricing/rule-input";
import { RULE_NAMES } from "@/modules/pricing/rule-text";

type Tier = RuleForm["tiers"][number];

/** Under every cost field (SRV-05). */
export const COST_HELP = "Only you see this. It is used to work out your profit.";

/**
 * The fields of one price rule (SRV-04 to SRV-06), the same everywhere a price is set. Only the
 * fields that the chosen kind of price uses are shown.
 */
export function RuleFields({
  value,
  onValueChange,
  errorFor,
  types = RULE_TYPES,
  label = "How is it charged?",
}: {
  value: RuleForm;
  onValueChange: (value: RuleForm) => void;
  /** the error of a field inside this rule: "price", "tiers.0.min" */
  errorFor: (path: string) => string | undefined;
  types?: readonly RuleType[];
  label?: string;
}) {
  const set = (patch: Partial<RuleForm>) => onValueChange({ ...value, ...patch });
  const { type } = value;
  const [limits, setLimits] = React.useState(Boolean(value.minQty || value.maxQty || value.minCharge));
  const canLimit = usesMinimumCharge(type) || usesQuantityLimits(type);
  const limitError = errorFor("minQty") ?? errorFor("maxQty") ?? errorFor("minCharge");

  const chooseType = (next: RuleType) =>
    set({ type: next, tiers: usesTiers(next) && value.tiers.length === 0 ? [{ min: "1", max: "", price: "", cost: "" }] : value.tiers });

  return (
    <div className="flex flex-col gap-5">
      <Field label={label} help={RULE_NAMES[type].help} error={errorFor("type")}>
        <ChoiceSelect value={type} onValueChange={chooseType} choices={types.map((t) => ({ value: t, label: RULE_NAMES[t].name }))} />
      </Field>
      {type === "PER_N_GUESTS" ? (
        <Field label="One for how many guests?" error={errorFor("perNGuests")}>
          <Input
            inputMode="numeric"
            className="max-w-32"
            value={value.perNGuests}
            onChange={(e) => set({ perNGuests: e.target.value })}
          />
        </Field>
      ) : null}
      {usesPrice(type) ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label={type === "CUSTOM" ? "Starting price" : "Selling price"}
            help="Leave empty for “Price on Request”. 0 means free."
            error={errorFor("price")}
          >
            <RupeeInput value={value.price} onValueChange={(price) => set({ price })} />
          </Field>
          <Field label="What it costs you" optional help={COST_HELP} error={errorFor("cost")}>
            <RupeeInput value={value.cost} onValueChange={(cost) => set({ cost })} />
          </Field>
        </div>
      ) : null}
      {usesTiers(type) ? (
        <TierRows
          unit={type === "GUEST_TIERS" ? "guests" : "pieces"}
          rows={value.tiers}
          onChange={(tiers) => set({ tiers })}
          errorFor={errorFor}
        />
      ) : null}
      {canLimit && !limits && !limitError ? (
        <Button type="button" variant="quiet" className="self-start px-0" onClick={() => setLimits(true)}>
          Add a minimum or maximum
        </Button>
      ) : null}
      {canLimit && (limits || limitError) ? (
        <div className="grid gap-5 sm:grid-cols-3 sm:items-start">
          {usesQuantityLimits(type) ? (
            <>
              <Field label="Lowest number" optional error={errorFor("minQty")}>
                <Input inputMode="numeric" value={value.minQty} onChange={(e) => set({ minQty: e.target.value })} />
              </Field>
              <Field label="Highest number" optional error={errorFor("maxQty")}>
                <Input inputMode="numeric" value={value.maxQty} onChange={(e) => set({ maxQty: e.target.value })} />
              </Field>
            </>
          ) : null}
          {usesMinimumCharge(type) ? (
            <Field label="Minimum charge" optional help="Charged when the sum is smaller." error={errorFor("minCharge")}>
              <RupeeInput value={value.minCharge} onValueChange={(minCharge) => set({ minCharge })} />
            </Field>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function TierRows({
  unit,
  rows,
  onChange,
  errorFor,
}: {
  unit: string;
  rows: Tier[];
  onChange: (rows: Tier[]) => void;
  errorFor: (path: string) => string | undefined;
}) {
  const change = (index: number, patch: Partial<Tier>) => onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const last = rows.at(-1);
  const add = () => {
    const from = Number(last?.max || last?.min || 0);
    onChange([...rows, { min: from ? String(from + 1) : "", max: "", price: "", cost: "" }]);
  };
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="font-medium">Prices by number of {unit}</legend>
      <p className="text-small text-charcoal-muted">
        Leave the last “to” empty for “and more”. Outside these ranges customers see “Price on Request”.
      </p>
      <ul className="flex flex-col gap-4">
        {rows.map((row, i) => {
          const field = (key: keyof Tier, label: React.ReactNode) => {
            const name = `${key === "min" ? "From" : key === "max" ? "To" : key === "price" ? "Selling price" : "Your cost"}, row ${i + 1}`;
            return (
              <Field label={label} error={errorFor(`tiers.${i}.${key}`)}>
                {key === "price" || key === "cost" ? (
                  <RupeeInput aria-label={name} value={row[key]} onValueChange={(v) => change(i, { [key]: v })} />
                ) : (
                  <Input inputMode="numeric" aria-label={name} value={row[key]} onChange={(e) => change(i, { [key]: e.target.value })} />
                )}
              </Field>
            );
          };
          return (
            <li key={i} className="flex items-start gap-1 border-b border-line pb-4 last:border-b-0 last:pb-0">
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_1.4fr_1.4fr]">
                {field("min", "From")}
                {field("max", "To")}
                {field("price", "Selling price")}
                {field("cost", "Your cost")}
              </div>
              <IconButton
                type="button"
                label={`Remove row ${i + 1}`}
                className="mt-6.5"
                disabled={rows.length === 1}
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
              >
                <XIcon />
              </IconButton>
            </li>
          );
        })}
      </ul>
      {errorFor("tiers") ? (
        <p role="alert" className="text-small font-medium text-danger">
          {errorFor("tiers")}
        </p>
      ) : null}
      <Button type="button" variant="secondary" size="sm" className="self-start" onClick={add}>
        <PlusIcon aria-hidden="true" />
        Add a range
      </Button>
    </fieldset>
  );
}
