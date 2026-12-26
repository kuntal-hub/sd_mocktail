"use client";

import { useRouter } from "next/navigation";
import { Controller, useWatch } from "react-hook-form";
import { CheckField } from "@/components/admin/fields";
import { ChoiceSelect, optionsFrom } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { Textarea } from "@/components/ui/textarea";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from "@/core/finance";
import { addExpenseAction } from "../../actions";
import { expenseForm } from "../../schema";
import { BillField } from "./bill-upload";
import { type PartnerChoice, PaymentFields } from "./payment-fields";

/** Records one expense (EXP-02). Every amount is checked and added up on the server. */
export function ExpenseForm({
  partners,
  bookings,
  bookingId = "",
  today,
}: {
  partners: PartnerChoice[];
  bookings: { id: string; label: string }[];
  /** chosen already, when the owner comes from the page of a booking */
  bookingId?: string;
  today: string;
}) {
  const router = useRouter();
  const once = useRequestKey();
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: expenseForm,
    defaultValues: {
      category: "" as never,
      description: "",
      amount: null,
      date: today,
      paid: "paid",
      paidAmount: null,
      paidOn: today,
      method: "" as never,
      partnerId: "",
      notes: "",
      billAssetId: "",
      bookingId,
      doubleCountOk: false,
    },
    action: (values) => once((key) => addExpenseAction(key, values)),
    onSuccess: ({ id, billSaved }) => router.push(`/admin/expenses/${id}${billSaved ? "" : "?bill=failed"}`),
  });
  const doubleCount = errorFor("doubleCountOk");
  const paid = useWatch({ control: form.control, name: "paid" });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <Controller
        control={form.control}
        name="category"
        render={({ field }) => (
          <Field label="Category" error={errorFor("category")}>
            <ChoiceSelect
              value={field.value}
              onValueChange={field.onChange}
              options={optionsFrom(EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS)}
              placeholder="Choose one"
            />
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="bookingId"
        render={({ field }) => (
          <Field label="Booking" help="It then counts in the profit of that booking." error={errorFor("bookingId")}>
            <ChoiceSelect value={field.value} onValueChange={field.onChange} options={[{ value: "", label: "Not for one booking" }, ...bookings.map((b) => ({ value: b.id, label: b.label }))]} />
          </Field>
        )}
      />
      <Field label="What was it for?" error={errorFor("description")}>
        <Input autoComplete="off" {...form.register("description")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="amount"
          render={({ field: { onChange, ...field } }) => (
            <Field label="Whole amount" error={errorFor("amount")}>
              <MoneyInput {...field} onValueChange={onChange} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="date"
          render={({ field }) => (
            <Field label="Expense date" help="It counts in the month of this date." error={errorFor("date")}>
              <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} max={today} />
            </Field>
          )}
        />
      </div>
      <Controller
        control={form.control}
        name="paid"
        render={({ field }) => (
          <SegmentedControl
            aria-label="Is it paid?"
            className="self-start"
            value={field.value}
            onValueChange={(next) => {
              field.onChange(next);
              form.clearErrors(); // what is asked changes, so old errors may name a hidden field
            }}
          >
            <SegmentedControlItem value="paid">Paid</SegmentedControlItem>
            <SegmentedControlItem value="part_paid">Part paid</SegmentedControlItem>
            <SegmentedControlItem value="unpaid">Not paid yet</SegmentedControlItem>
          </SegmentedControl>
        )}
      />
      {paid === "part_paid" ? (
        <Controller
          control={form.control}
          name="paidAmount"
          render={({ field: { onChange, ...field } }) => (
            <Field label="Paid so far" className="sm:max-w-[calc(50%-0.625rem)]" error={errorFor("paidAmount")}>
              <MoneyInput {...field} onValueChange={onChange} />
            </Field>
          )}
        />
      ) : null}
      {paid === "unpaid" ? null : (
        <PaymentFields control={form.control as never} errorFor={errorFor as never} partners={partners} today={today} />
      )}
      <Field label="Notes" optional error={errorFor("notes")}>
        <Textarea rows={3} {...form.register("notes")} />
      </Field>
      <Controller
        control={form.control}
        name="billAssetId"
        render={({ field }) => (
          <Field label="Bill" optional help="Private. Only you can open it." error={errorFor("billAssetId")}>
            <BillField value={field.value} onChange={field.onChange} />
          </Field>
        )}
      />
      {doubleCount || form.watch("doubleCountOk") ? (
        <Controller
          control={form.control}
          name="doubleCountOk"
          render={({ field }) => <CheckField label="It is not part of what a vendor charges" error={doubleCount} value={field.value} onValueChange={field.onChange} />}
        />
      ) : null}
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        Save expense
      </Button>
    </form>
  );
}
