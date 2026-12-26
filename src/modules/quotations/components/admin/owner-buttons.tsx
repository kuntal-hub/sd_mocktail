"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { ChoiceSelect } from "@/components/admin/fields";
import { DecisionButton } from "@/components/admin/decision-button";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Combobox } from "@/components/ui/command";
import { Field } from "@/components/ui/field";
import type { Result } from "@/core/result";
import { copyToBookingAction, startDraftAction, writeDownAnswerAction } from "../../actions";

function useOpenDraft() {
  const router = useRouter();
  const text = useErrorText();
  const [busy, start] = React.useTransition();
  const open = (action: () => Promise<Result<string>>) =>
    start(async () => {
      const result = await action().catch(() => null);
      if (result?.ok) router.push(`/admin/quotations/${result.data}`);
      else toast.error(text(result ? result.error : { messageKey: "errors.offline" }));
    });
  return { open, busy };
}

/** Opens the draft of a booking, and makes one first when there is none. */
export function StartQuotation({
  bookingId,
  changeRequestId = "",
  children,
  ...props
}: Omit<ButtonProps, "onClick" | "loading"> & { bookingId: string; changeRequestId?: string }) {
  const { open, busy } = useOpenDraft();
  return (
    <Button type="button" {...props} loading={busy} onClick={() => open(() => startDraftAction({ bookingId, changeRequestId }))}>
      {children}
    </Button>
  );
}

export interface BookingChoice {
  id: string;
  label: string;
  detail: string;
}

/** Picks a booking that is being quoted: for a new quotation, one from a package, or a copy of `revisionId` (QT-01). */
export function PickBooking({
  bookings,
  packages,
  revisionId,
  label,
  button,
}: {
  bookings: BookingChoice[];
  packages?: { id: string; name: string }[];
  revisionId?: string;
  label: string;
  button: string;
}) {
  const { open, busy } = useOpenDraft();
  const [id, setId] = React.useState<string | null>(null);
  const [packageId, setPackageId] = React.useState("");
  return (
    <div className="flex flex-col gap-4">
      {packages ? (
        <Field label="Package">
          <ChoiceSelect value={packageId} onValueChange={setPackageId} choices={packages.map((p) => ({ value: p.id, label: p.name }))} />
        </Field>
      ) : null}
      <Field label={label}>
        <Combobox
          value={id}
          onValueChange={setId}
          placeholder="Choose a booking"
          searchPlaceholder="Search by name or number"
          options={bookings.map((b) => ({ value: b.id, label: b.label, description: b.detail, keywords: [b.detail] }))}
        />
      </Field>
      <Button
        type="button"
        variant={revisionId ? "secondary" : "primary"}
        className="self-start"
        disabled={!id || (packages !== undefined && !packageId)}
        loading={busy}
        onClick={() => id && open(() => (revisionId ? copyToBookingAction({ revisionId, bookingId: id }) : startDraftAction({ bookingId: id, changeRequestId: "", packageId })))}
      >
        {button}
      </Button>
    </div>
  );
}

/** What the customer said by phone or in person; the history says that the owner wrote it down. */
export function WriteDownAnswer({ revisionId, customer, isChange }: { revisionId: string; customer: string; isChange: boolean }) {
  return (
    <div className="flex flex-wrap gap-3">
      <DecisionButton
        label="They accept"
        title={`${customer} accepts this price?`}
        description="The price is fixed from now on. The history says that you wrote this down for them."
        done="Accepted. The price is fixed."
        secondary
        action={() => writeDownAnswerAction({ revisionId, action: "accept" })}
      />
      <DecisionButton
        label="They want changes"
        title="What should be different?"
        description="You can then prepare a new revision."
        reasonLabel="What they asked for"
        done="Written down."
        secondary
        action={(text) => writeDownAnswerAction({ revisionId, action: "request_changes", text })}
      />
      <DecisionButton
        label="They say no"
        title="They say no to this price?"
        description={isChange ? "The booking stays as it was agreed before." : "The booking stays open, so you can make another offer."}
        reasonLabel="Their reason"
        done="Written down."
        secondary
        action={(text) => writeDownAnswerAction({ revisionId, action: "reject", text, close: false })}
      />
      {isChange ? null : (
        <DecisionButton
          label="They want no other offer"
          title="Close this booking?"
          description="It moves to the cancelled bookings. Nothing was paid, so nothing has to be returned."
          reasonLabel="Their reason"
          done="The booking is closed."
          destructive
          action={(text) => writeDownAnswerAction({ revisionId, action: "reject", text, close: true })}
        />
      )}
    </div>
  );
}
