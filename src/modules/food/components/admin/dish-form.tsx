"use client";

import { XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BothLanguages, CheckField, ChoiceSelect, RupeeInput } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { COST_HELP, RuleFields } from "@/components/admin/pricing/rule-fields";
import { PanelSection } from "@/components/panel/section";
import { IconButton } from "@/components/ui/button";
import { Combobox } from "@/components/ui/command";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { RuleType } from "@/core/pricing";
import { saveDishAction } from "../../actions";
import type { DishOption } from "../../admin-queries";
import { type DishForm as Values, dishInput } from "../../schema";
import { DIET_CHOICES } from "./diet-mark";

const TIER_CHOICES = [
  { value: "normal", label: "Normal" },
  { value: "premium", label: "Premium" },
] as const;
/** Kinds of price that make sense for a counter: nobody chooses its hours or pieces on a menu. */
const COUNTER_TYPES: RuleType[] = ["ON_REQUEST", "FIXED", "PER_PERSON", "GUEST_TIERS", "PER_N_GUESTS", "CUSTOM"];

/** Adds or changes a dish (FOOD-01), with what each price field means (FOOD-04). */
export function DishForm({
  dish,
  categories,
  options,
}: {
  dish: Values;
  categories: { id: string; nameEn: string }[];
  /** the dishes that can be alternatives */
  options: DishOption[];
}) {
  const router = useRouter();
  const isNew = dish.id === "";
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: dishInput,
    values: dish,
    action: saveDishAction,
    onSuccess: (id, { nameEn }) => {
      if (!isNew) return;
      toast.success(`“${nameEn}” added.`);
      router.push(`/admin/catering/dishes/${id}`);
    },
  });
  const counter = bind("isLiveCounter");
  const tier = bind("tier");
  const alternatives = bind("alternativeIds");
  return (
    <form onSubmit={submit} noValidate className={isNew ? undefined : "border-t border-line py-8"}>
      <PanelSection title="The dish">
        <div className="flex flex-col gap-5">
          <BothLanguages
            label="Name"
            en={form.register("nameEn")}
            bn={form.register("nameBn")}
            enError={errorFor("nameEn")}
            bnError={errorFor("nameBn")}
          />
          <Field label="Category" error={errorFor("categoryId")}>
            <ChoiceSelect {...bind("categoryId")} choices={categories.map((c) => ({ value: c.id, label: c.nameEn }))} />
          </Field>
          <Field label="Food type" error={errorFor("diet")}>
            <ChoiceSelect {...bind("diet")} choices={DIET_CHOICES} />
          </Field>
          <BothLanguages
            label="Description"
            optional
            rows={2}
            en={form.register("descriptionEn")}
            bn={form.register("descriptionBn")}
            enError={errorFor("descriptionEn")}
            bnError={errorFor("descriptionBn")}
          />
          <Field
            label="Other spellings"
            optional
            help="Separated by commas. Customers find the dish with these words too, for example “phuchka, panipuri”."
            error={errorFor("keywords")}
          >
            <Input {...form.register("keywords")} />
          </Field>
        </div>
      </PanelSection>
      <PanelSection
        title="Price"
        description="The plate rate covers ordinary dishes. Only premium dishes and live counters change the price of a menu."
      >
        <div className="flex flex-col gap-5">
          <CheckField
            label="This is a live counter"
            help="For example fuchka or jhalmuri made in front of the guests. A counter has its own price and is not part of the plate rate."
            value={counter.value}
            onValueChange={(on) => {
              counter.onValueChange(on);
              form.setValue("countsTowardSlab", !on);
            }}
          />
          {counter.value ? (
            <RuleFields
              {...bind("counterRule")}
              types={COUNTER_TYPES}
              label="How is the counter charged?"
              errorFor={(path) => errorFor(`counterRule.${path}` as "counterRule.price")}
            />
          ) : (
            <>
              <Field label="Class" help="A premium dish can add an amount to every plate." error={errorFor("tier")}>
                <ChoiceSelect {...tier} choices={TIER_CHOICES} />
              </Field>
              {tier.value === "premium" ? (
                <Field
                  label="Extra per plate"
                  help="Added to the price of every plate when this dish is on the menu. Enter 0 when it is included. Leave empty for “Price on Request”."
                  error={errorFor("surcharge")}
                >
                  <RupeeInput {...bind("surcharge")} />
                </Field>
              ) : null}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Selling price per plate"
                  optional
                  help="Only for your own reference and single orders. It never changes the price of a menu."
                  error={errorFor("selling")}
                >
                  <RupeeInput {...bind("selling")} />
                </Field>
                <Field label="What it costs you per plate" optional help={COST_HELP} error={errorFor("cost")}>
                  <RupeeInput {...bind("cost")} />
                </Field>
              </div>
            </>
          )}
          <CheckField
            label="Counts as an item"
            help="The plate rate depends on the number of items. Water, papad and paan masala count too, unless you take the tick away."
            {...bind("countsTowardSlab")}
          />
        </div>
      </PanelSection>
      <PanelSection title="Availability">
        <div className="flex flex-col gap-5">
          <CheckField
            label="Available now"
            help="Take the tick away while it cannot be had, for example out of season. Customers then see the alternatives."
            {...bind("available")}
          />
          <CheckField label="Show to customers" help="A hidden dish stays in your list." {...bind("active")} />
          <Field label="Alternatives" optional help="Offered when this dish is not available. Choose one after the other.">
            <Combobox
              value={null}
              placeholder="Add a dish"
              searchPlaceholder="Search in English or Bengali"
              options={dishChoices(options.filter((o) => o.id !== dish.id && !alternatives.value.includes(o.id)))}
              onValueChange={(id) => id && alternatives.onValueChange([...alternatives.value, id])}
            />
          </Field>
          {alternatives.value.length > 0 ? (
            <ul aria-label="Chosen alternatives" className="flex flex-wrap gap-2">
              {alternatives.value.map((id) => {
                const name = options.find((o) => o.id === id)?.nameEn ?? "Archived dish";
                return (
                  <li key={id} className="inline-flex items-center rounded-pill border border-line bg-white pl-4">
                    {name}
                    <IconButton
                      type="button"
                      label={`Remove ${name}`}
                      onClick={() => alternatives.onValueChange(alternatives.value.filter((a) => a !== id))}
                    >
                      <XIcon />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </PanelSection>
      <div className="border-t border-line pt-6">
        <FormEnd label={isNew ? "Add dish" : "Save changes"} {...state} />
      </div>
    </form>
  );
}

/** Dishes for a searchable list; Bengali names and other spellings find them too. */
export const dishChoices = (options: DishOption[]) =>
  options.map((o) => ({
    value: o.id,
    label: o.nameEn,
    keywords: [o.nameBn, ...o.keywords],
    description: [o.nameBn, o.category, o.usable ? "" : "not available now"].filter(Boolean).join(" · "),
  }));
