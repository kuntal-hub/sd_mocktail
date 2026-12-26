"use client";

import { Controller, useWatch } from "react-hook-form";
import { AmountField, MovedFields } from "@/components/admin/money-fields";
import { ChoiceSelect, optionsFrom } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { formatINR } from "@/core/money";
import { recordRefundAction } from "../../actions";
import { REFUND_KIND_LABELS, type RefundKind } from "../../constants";
import { refundForm } from "../../schema";

/**
 * Money that goes back to the customer, or a price that becomes lower (PAY-06). `owedPaise` is what
 * the customer must get back now; without it only the price can be reduced.
 */
export function RefundForm({ bookingId, cancelled, owedPaise, today }: { bookingId: string; cancelled: boolean; owedPaise: number; today: string }) {
  const kinds: RefundKind[] = cancelled ? ["cancellation"] : owedPaise > 0 ? ["overpayment", "price_reduction"] : ["price_reduction"];
  const once = useRequestKey();
  const blank = () => ({
    bookingId,
    kind: kinds[0]!,
    paid: kinds[0] !== "price_reduction",
    amount: null,
    paidOn: today,
    // Not asked when no money moves; it is never shown then.
    method: (kinds[0] === "price_reduction" ? "other" : "") as never,
    reference: "",
    reason: "",
  });
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: refundForm,
    defaultValues: blank(),
    action: (values) => once((key) => recordRefundAction(key, values)),
    onSuccess: () => form.reset(blank()),
  });
  const [kind, paid] = useWatch({ control: form.control, name: ["kind", "paid"] });
  const setPaid = (next: boolean) => {
    form.setValue("paid", next);
    form.setValue("method", (next ? "" : "other") as never);
    form.clearErrors(); // what is asked changes, so old errors may name a hidden field
  };
  const shared = { control: form.control as never, errorFor: errorFor as never };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">Saved. The customer is told.</FormMessage> : null}
      {kinds.length > 1 ? (
        <Controller
          control={form.control}
          name="kind"
          render={({ field }) => (
            <Field label="What it is for" error={errorFor("kind")}>
              <ChoiceSelect
                value={field.value}
                onValueChange={(next) => {
                  field.onChange(next);
                  setPaid(next !== "price_reduction");
                }}
                options={optionsFrom(kinds, REFUND_KIND_LABELS)}
              />
            </Field>
          )}
        />
      ) : null}
      {kind === "price_reduction" ? (
        <div className="flex flex-col gap-2">
          <SegmentedControl aria-label="How the customer gets it" className="self-start" value={paid ? "back" : "less"} onValueChange={(v) => setPaid(v === "back")}>
            <SegmentedControlItem value="less">They pay less</SegmentedControlItem>
            <SegmentedControlItem value="back">Money goes back</SegmentedControlItem>
          </SegmentedControl>
          <p className="text-small text-charcoal-muted">
            {paid ? "The price becomes lower, and you have already sent this money back." : "The price becomes lower by this amount. No money moves now."}
          </p>
        </div>
      ) : null}
      <AmountField {...shared} label={paid ? "Amount sent back" : "Amount taken off the price"} help={owedPaise > 0 && kind !== "price_reduction" ? `You owe the customer ${formatINR(owedPaise)}.` : undefined} />
      {paid ? <MovedFields {...shared} dayLabel="Sent back on" today={today} /> : null}
      <Field label="Reason" help="The customer reads this." error={errorFor("reason")}>
        <Textarea rows={2} {...form.register("reason")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {paid ? "Record refund" : "Reduce the price"}
      </Button>
    </form>
  );
}
