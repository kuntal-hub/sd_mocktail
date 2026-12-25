"use client";

import { ChoiceSelect } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { BOOKING_STATUS_LABELS, BOOKING_STATUSES, type BookingStatus } from "@/core/workflow";
import { correctStatusAction, saveCaseNotesAction } from "../../actions";
import { caseNotes, statusCorrection } from "../../schema";

export function NotesForm({ id, version, notes }: { id: string; version: number; notes: string }) {
  const { form, submit, errorFor, formError, invalid, saved, busy } = useOwnerForm({
    schema: caseNotes,
    values: { id, version, notes },
    action: saveCaseNotesAction,
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Your notes" optional help="Only you see this." error={errorFor("notes")}>
        <Textarea rows={4} {...form.register("notes")} />
      </Field>
      <FormEnd label="Save notes" busy={busy} saved={saved} invalid={invalid} formError={formError} />
    </form>
  );
}

/** WF-01: for a status that is wrong. Everything a normal step would do besides the status is not done here. */
export function CorrectionForm({ id, version, status }: { id: string; version: number; status: BookingStatus }) {
  const { form, submit, bind, errorFor, formError, invalid, saved, busy } = useOwnerForm({
    schema: statusCorrection,
    values: { id, version, to: "" as BookingStatus, reason: "" },
    action: correctStatusAction,
  });
  return (
    <details className="group rounded-panel border border-line bg-white">
      <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-medium text-forest">The status is wrong</summary>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 border-t border-line p-4">
        <p className="text-charcoal-muted">
          This only puts the status right. It sends no quotation, takes no payment and tells nobody. The history keeps your reason.
        </p>
        <Field label="Right status" error={errorFor("to")}>
          <ChoiceSelect
            {...bind("to")}
            choices={BOOKING_STATUSES.filter((s) => s !== "DRAFT" && s !== status).map((s) => ({ value: s, label: BOOKING_STATUS_LABELS[s] }))}
          />
        </Field>
        <Field label="Reason" error={errorFor("reason")}>
          <Textarea rows={2} {...form.register("reason")} />
        </Field>
        <FormEnd label="Correct the status" busy={busy} saved={saved} invalid={invalid} formError={formError} />
      </form>
    </details>
  );
}
