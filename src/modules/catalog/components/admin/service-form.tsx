"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BothLanguages, CheckField, CheckList, ChoiceSelect, PairList } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { Field } from "@/components/ui/field";
import { saveServiceAction } from "../../actions";
import type { Fulfilment } from "../../constants";
import { type ServiceForm as Values, serviceInput } from "../../schema";

const FULFILMENT_CHOICES: { value: Fulfilment; label: string }[] = [
  { value: "in_house", label: "Our own team" },
  { value: "vendor", label: "A vendor" },
];

/** Adds a service, or changes its texts (SRV-02). Prices and pictures are saved on their own. */
export function ServiceForm({
  service,
  categories,
  zones,
}: {
  service: Values;
  categories: { id: string; name: string; children: { id: string; name: string }[] }[];
  zones: { id: string; name: string }[];
}) {
  const router = useRouter();
  const isNew = service.id === "";
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: serviceInput,
    values: service,
    action: saveServiceAction,
    onSuccess: (id, { nameEn }) => {
      if (!isNew) return;
      toast.success(`“${nameEn}” added as a draft.`);
      router.push(`/admin/services/${id}`);
    },
  });
  const texts = (label: string, en: "nameEn" | "descriptionEn" | "detailsEn" | "availabilityEn", help?: string, rows?: number) => {
    const bn = en.replace(/En$/, "Bn") as "nameBn" | "descriptionBn" | "detailsBn" | "availabilityBn";
    return (
      <BothLanguages
        label={label}
        optional={en !== "nameEn"}
        help={help}
        rows={rows}
        en={form.register(en)}
        bn={form.register(bn)}
        enError={errorFor(en)}
        bnError={errorFor(bn)}
      />
    );
  };
  const category = bind("categoryId");
  const subcategories = categories.find((c) => c.id === category.value)?.children ?? [];
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      {texts("Name", "nameEn")}
      <Field label="Category" error={errorFor("categoryId")}>
        <ChoiceSelect
          value={category.value}
          onValueChange={(id) => {
            category.onValueChange(id);
            form.setValue("subcategoryId", "");
          }}
          choices={categories.map((c) => ({ value: c.id, label: c.name }))}
        />
      </Field>
      {subcategories.length > 0 ? (
        <Field label="Subcategory" optional error={errorFor("subcategoryId")}>
          <ChoiceSelect
            {...bind("subcategoryId")}
            none="No subcategory"
            choices={subcategories.map((c) => ({ value: c.id, label: c.name }))}
          />
        </Field>
      ) : null}
      {texts("Short description", "descriptionEn", "One or two sentences for the list of services.", 2)}
      {texts("Full description", "detailsEn", "Shown on the page of this service.", 5)}
      <PairList
        legend="What is included"
        help="One thing per line, for example “Setup and removal”."
        itemName="line"
        {...bind("includedItems")}
        errorAt={(i, side) => errorFor(`includedItems.${i}.${side}`)}
        error={errorFor("includedItems")}
      />
      {texts("When it is available", "availabilityEn", "For example “Not on Mondays” or “Outdoor events only”.")}
      <CheckList
        legend="Areas"
        help="Leave all empty when you offer it everywhere."
        empty="No areas yet. Add them under Pricing Management."
        options={zones}
        {...bind("zoneIds")}
      />
      <Field label="Who does the work?" help="Only you see this." error={errorFor("fulfilment")}>
        <ChoiceSelect {...bind("fulfilment")} choices={FULFILMENT_CHOICES} />
      </Field>
      <CheckField label="Featured" help="Shown on the home page." {...bind("featured")} />
      <CheckField label="Popular" help="Gets a “Popular” mark in the lists." {...bind("popular")} />
      <FormEnd label={isNew ? "Add as a draft" : "Save changes"} {...state} />
    </form>
  );
}
