"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DecisionButton } from "@/components/admin/decision-button";
import { BothLanguages, CheckField, CheckList, ChoiceSelect, DateField, RupeeInput } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { archiveDiscountAction, saveDiscountAction } from "../../actions";
import { type DiscountForm as Values, discountInput } from "../../schema";

const LIST = "/admin/pricing?view=discounts";

/** An automatic offer (§9.4). */
export function DiscountForm({ discount, eventTypes }: { discount: Values; eventTypes: { id: string; name: string }[] }) {
  const router = useRouter();
  const isNew = discount.id === "";
  const { form, submit, bind, errorFor, ...state } = useOwnerForm({
    schema: discountInput,
    values: discount,
    action: saveDiscountAction,
    onSuccess: () => {
      toast.success("Discount saved.");
      router.push(LIST);
    },
  });
  const kind = bind("kind");
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <BothLanguages
        label="Name"
        help="Customers see it in their estimate, for example “Winter offer”."
        en={form.register("nameEn")}
        bn={form.register("nameBn")}
        enError={errorFor("nameEn")}
        bnError={errorFor("nameBn")}
      />
      <Field label="Kind" error={errorFor("kind")}>
        <ChoiceSelect
          {...kind}
          choices={[
            { value: "percent", label: "A percentage" },
            { value: "fixed", label: "A fixed amount" },
          ]}
        />
      </Field>
      {kind.value === "percent" ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Percentage" error={errorFor("percent")}>
            <Input inputMode="decimal" {...form.register("percent")} />
          </Field>
          <Field label="At most" optional help="The largest amount this offer can take off." error={errorFor("cap")}>
            <RupeeInput {...bind("cap")} />
          </Field>
        </div>
      ) : (
        <Field label="Amount" error={errorFor("amount")}>
          <RupeeInput {...bind("amount")} />
        </Field>
      )}
      <Field label="Only for orders from" optional help="Smaller orders do not get it." error={errorFor("minOrder")}>
        <RupeeInput {...bind("minOrder")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <DateField label="First day" help="The day the customer asks, not the day of the event." error={errorFor("validFrom")} {...bind("validFrom")} />
        <DateField label="Last day" error={errorFor("validTo")} {...bind("validTo")} />
      </div>
      <CheckList legend="Kinds of event" help="Leave all empty for every event." options={eventTypes} {...bind("eventTypeIds")} />
      <CheckField label="In use" {...bind("active")} />
      <FormEnd label={isNew ? "Add discount" : "Save changes"} {...state}>
        {isNew ? null : (
          <DecisionButton
            label="Archive"
            destructive
            title={`Archive “${discount.nameEn}”?`}
            description="New estimates no longer get it. Quotations you already sent keep it."
            done="Archived."
            action={async () => {
              const result = await archiveDiscountAction(discount.id);
              if (result.ok) router.push(LIST);
              return result;
            }}
          />
        )}
      </FormEnd>
    </form>
  );
}
