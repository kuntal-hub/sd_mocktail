"use client";

import { Controller } from "react-hook-form";
import * as React from "react";
import { DecisionButton } from "@/components/admin/decision-button";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import { formatINR } from "@/core/money";
import { canCancel } from "@/core/workflow";
import { cancelBookingAction, confirmWithoutAdvanceAction, declineCancellationAction, moveStageAction } from "../../actions";
import type { CaseRecord } from "../../queries";
import { cancelDecision } from "../../schema";

/** What happens next, in one sentence and at most one button (DESIGN-SYSTEM §7.3). */
export function NextStep({ booking, advanceLeftPaise, missing }: { booking: CaseRecord; advanceLeftPaise: number; missing: string[] }) {
  const { id, version } = booking;
  switch (booking.status) {
    case "UNDER_REVIEW":
      return <p>Ask vendors for a price below, or prepare the quotation right away.</p>;
    case "VENDOR_QUOTE_REQUESTED":
      return <p>Waiting for a vendor. You can also go on without their price and prepare the quotation.</p>;
    case "VENDOR_QUOTE_RECEIVED":
      return <p>A vendor has sent a price. Compare below, then prepare the quotation.</p>;
    case "QUOTATION_PREPARED":
      return <p>Finish the quotation and send it.</p>;
    case "QUOTATION_SENT":
      return <p>Waiting for the customer’s answer to the quotation.</p>;
    case "NEGOTIATION":
      return <p>The customer wants something else. Make a new revision of the quotation.</p>;
    case "AWAITING_ADVANCE":
      return (
        <div className="flex flex-col items-start gap-4">
          <p>
            {advanceLeftPaise > 0
              ? `${formatINR(advanceLeftPaise)} of the advance is missing. Record the payment below when it has arrived, and the booking is confirmed by itself.`
              : "The advance is there. Confirm the booking."}
          </p>
          <DecisionButton
            label={advanceLeftPaise > 0 ? "Confirm without the full advance" : "Confirm the booking"}
            title="Confirm this booking?"
            description="The date is held, the customer is told, and vendors whose price you approved get the job. Your reason is kept in the log."
            reasonLabel="Why you confirm it now"
            done="The booking is confirmed."
            secondary={advanceLeftPaise > 0}
            action={(reason) => confirmWithoutAdvanceAction({ id, version, reason })}
          />
        </div>
      );
    case "CONFIRMED":
      return (
        <p>
          {missing.length > 0
            ? `Nobody has taken these yet: ${missing.join(", ")}. Approve a vendor’s price below, or set “Done by: our own team” in the event details.`
            : "Everyone is arranged."}
        </p>
      );
    case "VENDOR_ASSIGNED":
      return (
        <div className="flex flex-col items-start gap-4">
          <p>Everyone is arranged. The next step starts by itself when a vendor reports that they have begun.</p>
          <DecisionButton
            label="Preparation has started"
            title="Has the preparation started?"
            description="The customer sees “Getting everything ready”."
            done="Preparation has started."
            secondary
            action={() => moveStageAction({ id, version, to: "PREPARATION" })}
          />
        </div>
      );
    case "PREPARATION":
      return (
        <div className="flex flex-col items-start gap-4">
          <p>On the day itself the booking moves on when the first vendor arrives, or when you say so.</p>
          <DecisionButton
            label="The event has started"
            title="Has the event started?"
            description="The customer sees “Event day”."
            done="The event is running."
            secondary
            action={() => moveStageAction({ id, version, to: "IN_PROGRESS" })}
          />
        </div>
      );
    case "IN_PROGRESS":
      return (
        <div className="flex flex-col items-start gap-4">
          <p>When everything is over, complete the booking. Work of vendors that is still open is finished with it.</p>
          <DecisionButton
            label="The event is completed"
            title="Complete this booking?"
            description="The customer gets a thank-you message. Payments that are still missing can be recorded afterwards."
            done="The booking is completed."
            action={() => moveStageAction({ id, version, to: "COMPLETED" })}
          />
        </div>
      );
    case "COMPLETED":
      return <p>The event is over. Record payments that are still missing below.</p>;
    case "REFUND_PENDING":
      return <p>Money is owed to the customer. Send it back, then record the refund below; the booking is finished with it.</p>;
    case "CANCELLED":
      return <p>This booking is cancelled. Nothing is owed to the customer.</p>;
    case "REFUNDED":
      return <p>This booking is cancelled and the customer has their money back.</p>;
    default:
      return <p>Open the request to start.</p>;
  }
}

export interface ChargeHint {
  paise: number;
  text: string;
}

/** The customer asked to cancel, or the owner decides it (D-038). The charge is never filled in silently. */
export function Cancellation({ booking, hint }: { booking: CaseRecord; hint: ChargeHint | null }) {
  const { cancellation } = booking;
  const asked = cancellation?.status === "requested";
  const [open, setOpen] = React.useState(asked);
  if (cancellation?.status === "approved") {
    return (
      <div className="flex flex-col gap-1">
        <p>
          Charge: <span className="font-medium tabular-nums">{formatINR(cancellation.chargePaise ?? 0)}</span>
        </p>
        <p className="wrap-anywhere">
          {cancellation.requestedBy === "customer" ? "The customer asked for it" : "You cancelled it"}: {cancellation.reason}
        </p>
        {cancellation.note ? <p className="wrap-anywhere">You wrote to the customer: {cancellation.note}</p> : null}
      </div>
    );
  }
  if (!canCancel(booking.status)) return <p className="text-charcoal-muted">This booking can no longer be cancelled.</p>;
  return (
    <div className="flex flex-col items-start gap-5">
      {asked ? (
        <div className="w-full rounded-panel bg-warning-bg p-4">
          <p className="font-medium">The customer asks to cancel</p>
          <p className="wrap-anywhere whitespace-pre-line">{cancellation.reason}</p>
        </div>
      ) : null}
      {open ? (
        <CancelForm booking={booking} hint={hint} asked={asked} onClose={asked ? undefined : () => setOpen(false)} />
      ) : (
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Cancel this booking
        </Button>
      )}
    </div>
  );
}

function CancelForm({ booking, hint, asked, onClose }: { booking: CaseRecord; hint: ChargeHint | null; asked: boolean; onClose?: () => void }) {
  const save = useVersionedSave(booking.version);
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: cancelDecision,
    defaultValues: { id: booking.id, version: booking.version, charge: null, reason: asked ? booking.cancellation!.reason : "", note: "" },
    action: (values) => save((version) => cancelBookingAction({ ...values, version })),
  });
  return (
    <form onSubmit={submit} noValidate className="flex w-full flex-col gap-5">
      <Controller
        control={form.control}
        name="charge"
        render={({ field: { onChange, ...field } }) => (
          <Field
            label="Cancellation charge"
            help={hint ? hint.text : booking.agreedPaise === null ? "No price was agreed, so write 0." : "Write 0 if there is no charge."}
            error={errorFor("charge")}
          >
            <MoneyInput {...field} onValueChange={onChange} />
          </Field>
        )}
      />
      {hint ? (
        <Button type="button" size="sm" variant="quiet" className="-mt-4 -ml-3 self-start" onClick={() => form.setValue("charge", hint.paise, { shouldValidate: true })}>
          Use {formatINR(hint.paise)}
        </Button>
      ) : null}
      <Field label="Reason" help="For your history. The customer does not see it." error={errorFor("reason")}>
        <Textarea rows={2} {...form.register("reason")} />
      </Field>
      <Field label="Message to the customer" optional error={errorFor("note")}>
        <Textarea rows={2} {...form.register("note")} />
      </Field>
      <p className="text-small text-charcoal-muted">Vendors are told that they are free again. If the customer paid more than the charge, the booking waits for the refund.</p>
      <FormMessage>{formError}</FormMessage>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="danger" loading={busy}>
          Cancel the booking
        </Button>
        {asked ? (
          <DecisionButton
            label="Do not cancel"
            title="Keep this booking?"
            description="It goes on as agreed. The customer reads your answer."
            reasonLabel="Your answer to the customer"
            done="Your answer is sent."
            secondary
            action={(note) => declineCancellationAction({ id: booking.id, version: booking.version, note })}
          />
        ) : null}
        {onClose ? (
          <Button type="button" variant="quiet" disabled={busy} onClick={onClose}>
            Back
          </Button>
        ) : null}
      </div>
    </form>
  );
}
