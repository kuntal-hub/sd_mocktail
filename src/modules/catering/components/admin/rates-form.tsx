"use client";

import * as React from "react";
import type { FieldErrors } from "react-hook-form";
import { ChoiceSelect } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { type GridCell, RateGrid, type Side } from "@/components/admin/pricing/rate-grid";
import { SlabEditor } from "@/components/admin/pricing/slab-editor";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { HelpTip } from "@/components/ui/help-tip";
import { Input } from "@/components/ui/input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { formatINR, parseRupees } from "@/core/money";
import { adjustPrice, ANY_ITEMS, CATERING_TYPES, type CateringType, type PricingConfig } from "@/core/pricing";
import { saveCateringRatesAction } from "../../actions";
import { TYPE_NAMES } from "../../names";
import { type CateringRatesForm as Values, cateringRatesInput } from "../../schema";
import { itemLines, rangeName } from "../../ranges";
import { TestCalculator } from "./test-calculator";

type Cells = Values["cells"][CateringType];

/** Catering Pricing Manager (§9.2): ranges, one table of rates per type, and a calculator to try them. */
export function RatesForm({ values, config }: { values: Values; config: PricingConfig }) {
  const [type, setType] = React.useState<CateringType>("FOOD_ONLY");
  const [side, setSide] = React.useState<Side>("price");
  const text = useErrorText();
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: cateringRatesInput,
    values,
    action: saveCateringRatesAction,
  });
  const draft = form.watch();
  const cells = bind(`cells.${type}`);
  const errors = (form.formState.errors.cells ?? {}) as Partial<Record<CateringType, FieldErrors<Cells>>>;
  const wrong = CATERING_TYPES.filter((t) => errors[t]);

  /** Rates of ranges that were taken away go with them, or they would come back as a mistake. */
  const setRanges = (field: "itemSlabs" | "guestSlabs", rows: Values["itemSlabs"]) => {
    const keys = new Set([ANY_ITEMS, ...rows.map((r) => r.key)]);
    const cellKey = field === "itemSlabs" ? "itemSlabKey" : "guestSlabKey";
    for (const t of CATERING_TYPES) bind(`cells.${t}`).onValueChange(draft.cells[t].filter((c) => keys.has(c[cellKey])));
    bind(field).onValueChange(rows);
  };

  const change = (changes: { row: string; column: string; value: string }[]) => {
    const next = new Map(cells.value.map((c) => [`${c.itemSlabKey} ${c.guestSlabKey}`, c]));
    for (const { row, column, value } of changes) {
      const key = `${row} ${column}`;
      const old = next.get(key) ?? { itemSlabKey: row, guestSlabKey: column, price: "", cost: "" };
      next.set(key, { ...old, [side]: value });
    }
    cells.onValueChange([...next.values()].filter((c) => c.price !== "" || c.cost !== ""));
  };

  const find = (row: string, column: string): GridCell | undefined =>
    cells.value.find((c) => c.itemSlabKey === row && c.guestSlabKey === column);
  const errorAt = (row: string, column: string) => {
    const index = cells.value.findIndex((c) => c.itemSlabKey === row && c.guestSlabKey === column);
    const message = index < 0 ? undefined : errors[type]?.[index]?.[side]?.message;
    return message ? text({ messageKey: message }) : undefined;
  };
  const slabError = (field: "itemSlabs" | "guestSlabs", i: number) => errorFor(`${field}.${i}.max`) ?? errorFor(`${field}.${i}.min`);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-10">
      <section aria-labelledby="ranges">
        <h2 id="ranges" className="font-display text-h4 text-forest">
          1. Ranges
        </h2>
        <p className="mb-4 max-w-measure text-charcoal-muted">
          The rate per plate depends on how many items are on the menu and how many guests come. The same ranges are used for all
          four types. Removing a range also removes its rates.
        </p>
        <div className="grid gap-8 rounded-panel border border-line bg-white p-4 md:grid-cols-2 md:p-6">
          <SlabEditor
            legend="Items on the menu"
            unit="items"
            value={draft.itemSlabs}
            onValueChange={(rows) => setRanges("itemSlabs", rows)}
            errorAt={(i) => slabError("itemSlabs", i)}
          />
          <SlabEditor
            legend="Guests"
            unit="guests"
            value={draft.guestSlabs}
            onValueChange={(rows) => setRanges("guestSlabs", rows)}
            errorAt={(i) => slabError("guestSlabs", i)}
          />
        </div>
      </section>

      <section aria-labelledby="rates" className="flex min-w-0 flex-col gap-4">
        <div>
          <h2 id="rates" className="font-display text-h4 text-forest">
            2. Rates per plate
          </h2>
          <p className="max-w-measure text-charcoal-muted">
            Leave a box empty for “Price on Request”. Move with Enter and the arrow keys. You can also paste a block copied from Excel
            or Google Sheets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl aria-label="Catering type" value={type} onValueChange={(v) => setType(v as CateringType)}>
            {CATERING_TYPES.map((t) => (
              <SegmentedControlItem key={t} value={t}>
                {TYPE_NAMES[t]}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <span className="inline-flex items-center gap-2">
            <SegmentedControl aria-label="What to fill in" value={side} onValueChange={(v) => setSide(v as Side)}>
              <SegmentedControlItem value="price">Selling rates</SegmentedControlItem>
              <SegmentedControlItem value="cost">My costs</SegmentedControlItem>
            </SegmentedControl>
            <HelpTip label="What are my costs for?">
              What one plate costs you. Only you see it. It is used to work out your profit and is never sent to customers or vendors.
            </HelpTip>
          </span>
        </div>
        {side === "cost" ? <p className="text-small font-medium text-forest">You are filling in your own costs. Customers never see them.</p> : null}
        <RateGrid
          key={`${type} ${side}`}
          caption={`${side === "price" ? "Selling rate" : "Your cost"} per plate for ${TYPE_NAMES[type]}, by items on the menu and guests`}
          rows={itemLines(type, draft)}
          columns={draft.guestSlabs.map((s) => ({ key: s.key, label: rangeName(s, "guests"), name: rangeName(s, "guests") }))}
          side={side}
          cell={find}
          onChange={change}
          errorAt={errorAt}
        />
        <p className="text-small text-charcoal-muted">
          {type === "SERVING_ONLY"
            ? "Serving usually costs the same for any number of items, so one row is enough. A rate in a row with a range counts first."
            : "“Any number” is used where the box of the matching range is empty."}
        </p>
        <GridTools
          key={`tools ${type} ${side}`}
          type={type}
          side={side}
          cells={draft.cells}
          onReplace={(next) => cells.onValueChange(next)}
        />
      </section>

      <section aria-labelledby="try">
        <h2 id="try" className="font-display text-h4 text-forest">
          3. Try it
        </h2>
        <p className="mb-4 max-w-measure text-charcoal-muted">
          Uses the rates above as they are now, also before you save them. Nothing here is kept.
        </p>
        <TestCalculator type={type} draft={draft} config={config} />
      </section>

      <section aria-label="Save" className="flex flex-col gap-5 border-t border-line pt-6">
        <Field
          label="Note"
          optional
          help="Helps you find this version later, for example “Winter rates”."
          className="max-w-xl"
          error={errorFor("note")}
        >
          <Input {...form.register("note")} />
        </Field>
        <FormEnd
          label="Save as a new version"
          savedText="Saved. New estimates use these rates from now on; old quotations keep theirs."
          {...state}
          formError={
            state.formError ?? (wrong.length > 0 ? `Not saved yet. Look at the rates of: ${wrong.map((t) => TYPE_NAMES[t]).join(", ")}.` : null)
          }
        />
      </section>
    </form>
  );
}

/** Copy from another type, and change everything by a percentage. Both only change what is on the screen. */
function GridTools({
  type,
  side,
  cells,
  onReplace,
}: {
  type: CateringType;
  side: Side;
  cells: Values["cells"];
  onReplace: (cells: Cells) => void;
}) {
  const [from, setFrom] = React.useState<CateringType | "">("");
  const [percent, setPercent] = React.useState("");
  const [message, setMessage] = React.useState<{ tone: "error" | "success"; text: string }>();
  const what = side === "price" ? "rates" : "costs";

  const copy = () => {
    if (!from) return setMessage({ tone: "error", text: "Choose the type to copy from." });
    const kept = new Map(cells[type].map((c) => [`${c.itemSlabKey} ${c.guestSlabKey}`, { ...c, [side]: "" }]));
    for (const c of cells[from]) {
      const key = `${c.itemSlabKey} ${c.guestSlabKey}`;
      kept.set(key, { price: "", cost: "", ...kept.get(key), itemSlabKey: c.itemSlabKey, guestSlabKey: c.guestSlabKey, [side]: c[side] });
    }
    onReplace([...kept.values()].filter((c) => c.price !== "" || c.cost !== ""));
    setMessage({ tone: "success", text: `Copied the ${what} of ${TYPE_NAMES[from]}. They are not saved yet.` });
  };

  const adjust = () => {
    const match = /^([+-]?)(\d{1,3}(?:\.\d{1,2})?)\s*%?$/.exec(percent.trim());
    const bp = match ? (parseRupees(match[2]!) ?? 0) * (match[1] === "-" ? -1 : 1) : 0;
    if (bp === 0) return setMessage({ tone: "error", text: "Enter a percentage, for example 10 or -5." });
    let changed = 0;
    const next = cells[type].map((c) => {
      const paise = c[side] === "" ? null : parseRupees(c[side]);
      const result = paise === null ? null : adjustPrice(paise, bp);
      if (result === null || result === paise) return c;
      changed += 1;
      return { ...c, [side]: formatINR(result, { symbol: false }) };
    });
    if (changed === 0) return setMessage({ tone: "error", text: `There are no ${what} here to change.` });
    onReplace(next);
    setMessage({
      tone: "success",
      text: `${changed} ${what} changed by ${percent.trim().replace(/%$/, "")}%, in whole rupees. They are not saved yet.`,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:gap-10">
        <div className="flex items-end gap-3">
          <Field label={`Copy ${what} from`} className="min-w-0 flex-1 sm:w-60 sm:flex-none">
            <ChoiceSelect
              value={from}
              onValueChange={setFrom}
              choices={CATERING_TYPES.filter((t) => t !== type).map((t) => ({ value: t, label: TYPE_NAMES[t] }))}
            />
          </Field>
          <Button type="button" variant="secondary" onClick={copy}>
            Copy
          </Button>
        </div>
        <div className="flex items-end gap-3">
          <Field label={`Change all ${what} here by %`} className="min-w-0 flex-1 sm:w-60 sm:flex-none">
            <Input
              inputMode="text"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                adjust();
              }}
            />
          </Field>
          <Button type="button" variant="secondary" onClick={adjust}>
            Change
          </Button>
        </div>
      </div>
      {message ? (
        <FormMessage tone={message.tone} className="self-start">
          {message.text}
        </FormMessage>
      ) : null}
    </div>
  );
}
