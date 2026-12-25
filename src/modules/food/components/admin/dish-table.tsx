"use client";

import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { type Choice, ChoiceSelect, RupeeInput } from "@/components/admin/fields";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { formatINR } from "@/core/money";
import { bulkEditDishesAction } from "../../actions";
import type { DishRow } from "../../admin-queries";
import { type BulkDishInput, bulkDishInput } from "../../schema";
import { DIET_CHOICES, DietMark } from "./diet-mark";
import { DishThumb } from "./dish-thumb";

type BulkField = BulkDishInput["field"];
const YES_NO: Choice[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];
const BULK: { value: BulkField; label: string; choices?: Choice[] }[] = [
  { value: "available", label: "Available now", choices: YES_NO },
  { value: "active", label: "Show to customers", choices: YES_NO },
  {
    value: "tier",
    label: "Class",
    choices: [
      { value: "normal", label: "Normal" },
      { value: "premium", label: "Premium" },
    ],
  },
  { value: "surcharge", label: "Extra per plate (premium dishes)" },
  { value: "diet", label: "Food type", choices: DIET_CHOICES },
  { value: "countsTowardSlab", label: "Counts as an item", choices: YES_NO },
  { value: "categoryId", label: "Category" },
];

/** The dishes of one page, with a change for several of them at once (FOOD-03). */
export function DishTable({ rows, categories, empty }: { rows: DishRow[]; categories: { id: string; nameEn: string }[]; empty: React.ReactNode }) {
  const [chosen, setChosen] = React.useState<string[]>([]);
  // A dish that left the list (another page, other words) must not be changed unseen.
  const ids = chosen.filter((id) => rows.some((r) => r.id === id));
  const toggle = (id: string, on: boolean) => setChosen(on ? [...ids, id] : ids.filter((i) => i !== id));
  const columns: Column<DishRow>[] = [
    {
      key: "name",
      header: (
        <span className="flex items-center gap-4">
          <Checkbox
            aria-label="Choose every dish on this page"
            checked={ids.length === 0 ? false : ids.length === rows.length ? true : "indeterminate"}
            onCheckedChange={(on) => setChosen(on === true ? rows.map((r) => r.id) : [])}
          />
          Dish
        </span>
      ),
      primary: true,
      cell: (r) => (
        <span className="flex items-center gap-4">
          <Checkbox aria-label={`Choose ${r.nameEn}`} checked={ids.includes(r.id)} onCheckedChange={(on) => toggle(r.id, on === true)} />
          <DishThumb imageUrl={r.imageUrl} kind={r.illustrationKey} />
          <span className="flex min-w-0 flex-col">
            <Link
              href={`/admin/catering/dishes/${r.id}`}
              className="inline-flex min-h-9 items-center font-medium text-forest underline underline-offset-4 pointer-coarse:min-h-11"
            >
              {r.nameEn}
            </Link>
            <span className="text-small font-normal text-charcoal-muted">
              {r.nameBn ? <span lang="bn">{r.nameBn}</span> : "No Bengali name yet"}
            </span>
          </span>
        </span>
      ),
    },
    { key: "category", header: "Category", cell: (r) => r.category },
    { key: "diet", header: "Food type", cell: (r) => <DietMark diet={r.diet} /> },
    {
      key: "price",
      header: "Effect on the price",
      cell: (r) =>
        r.isLiveCounter
          ? r.counterPriced
            ? "Counter, own price"
            : "Counter, Price on Request"
          : r.tier === "normal"
            ? "In the plate rate"
            : r.surchargePaise === null
              ? "Premium, Price on Request"
              : r.surchargePaise === 0
                ? "Premium, included"
                : `Premium, +${formatINR(r.surchargePaise)} per plate`,
    },
    {
      key: "marks",
      header: "Notes",
      cell: (r) => {
        const notes = [
          !r.countsTowardSlab && "Not counted",
          !r.available && "Not available",
          !r.active && "Hidden",
        ].filter((n) => n !== false);
        return notes.length === 0 ? (
          "None"
        ) : (
          <span className="inline-flex flex-wrap gap-1.5">
            {notes.map((n) => (
              <Badge key={n}>{n}</Badge>
            ))}
          </span>
        );
      },
    },
  ];
  return (
    <>
      <ResponsiveTable caption="Dishes, by name" rows={rows} rowKey={(r) => r.id} empty={empty} columns={columns} />
      {ids.length > 0 ? <BulkBar ids={ids} categories={categories} onDone={() => setChosen([])} /> : null}
    </>
  );
}

function BulkBar({ ids, categories, onDone }: { ids: string[]; categories: { id: string; nameEn: string }[]; onDone: () => void }) {
  const text = useErrorText();
  const [field, setField] = React.useState<BulkField>("available");
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState<string>();
  const [busy, start] = React.useTransition();
  const choices = field === "categoryId" ? categories.map((c) => ({ value: c.id, label: c.nameEn })) : BULK.find((b) => b.value === field)!.choices;
  const count = ids.length === 1 ? "1 dish" : `${ids.length} dishes`;

  const apply = () => {
    setError(undefined);
    const parsed = bulkDishInput.safeParse({ ids, field, value });
    // An empty amount is allowed: it means "Price on Request".
    if (!parsed.success) return setError(text({ messageKey: value ? parsed.error.issues[0]!.message : "validation.chooseOne" }));
    start(async () => {
      const result = await bulkEditDishesAction({ ids, field, value }).catch(() => null);
      if (!result?.ok) return setError(text(result ? result.error : { messageKey: "errors.offline" }));
      toast.success(result.data === 1 ? "1 dish changed." : `${result.data} dishes changed.`);
      onDone();
    });
  };

  return (
    <section
      aria-label="Change the chosen dishes"
      className="sticky bottom-0 z-10 mt-4 flex flex-col gap-3 rounded-t-panel border border-line-strong bg-white p-4 shadow-float"
    >
      <h2 className="font-sans text-body font-medium">Change {count}</h2>
      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <Field label="What" className="md:w-72">
          <ChoiceSelect
            value={field}
            choices={BULK}
            onValueChange={(next) => {
              setField(next);
              setValue("");
              setError(undefined);
            }}
          />
        </Field>
        <Field label="New value" className="md:w-64">
          {choices ? (
            <ChoiceSelect value={value} choices={choices} onValueChange={setValue} />
          ) : (
            <RupeeInput value={value} onValueChange={setValue} placeholder="Price on Request" />
          )}
        </Field>
        <div className="flex gap-3">
          <Button loading={busy} onClick={apply}>
            Change
          </Button>
          <Button variant="quiet" className="px-2" onClick={onDone}>
            Choose none
          </Button>
        </div>
      </div>
      {field === "surcharge" ? (
        <p className="text-small text-charcoal-muted">Only premium dishes get it. Empty means “Price on Request”, 0 means included.</p>
      ) : null}
      <FormMessage>{error}</FormMessage>
    </section>
  );
}
