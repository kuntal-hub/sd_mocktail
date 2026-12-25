"use client";

import { BothLanguages, CheckField, ChoiceSelect } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { saveTaxAction } from "../../actions";
import { type TaxForm as Values, taxInput } from "../../schema";

/** Tax on every price (§9.4, A-7). Off until the owner turns it on. */
export function TaxForm({ tax }: { tax: Values }) {
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({ schema: taxInput, values: tax, action: saveTaxAction });
  const included = bind("pricesIncludeTax");
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <CheckField
        label="Charge tax"
        help="Turn this on only when your business is registered for GST. Ask your accountant which rate applies."
        {...bind("enabled")}
      />
      <Field label="Rate in %" error={errorFor("rate")} className="max-w-40">
        <Input inputMode="decimal" {...form.register("rate")} />
      </Field>
      <Field
        label="The prices you enter"
        help={included.value ? "The total stays the same; the tax inside it is shown to the customer." : "The tax is added below the sum as its own line."}
      >
        <ChoiceSelect
          value={included.value ? "in" : "out"}
          onValueChange={(v) => included.onValueChange(v === "in")}
          choices={[
            { value: "out", label: "are without tax" },
            { value: "in", label: "already contain the tax" },
          ]}
        />
      </Field>
      <BothLanguages
        label="Name on estimates"
        optional
        help="If this is empty, “GST” is used."
        en={form.register("labelEn")}
        bn={form.register("labelBn")}
        enError={errorFor("labelEn")}
        bnError={errorFor("labelBn")}
      />
      <FormEnd label="Save tax setting" {...state} />
    </form>
  );
}
