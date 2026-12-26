"use client";

import { ChevronDownIcon } from "lucide-react";
import * as React from "react";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { NOTIFICATIONS, type NotificationType } from "@/core/notifications";
import { saveTemplateAction } from "../../actions";
import type { TemplateRow } from "../../queries";
import { templateForm } from "../../schema";

const NAMES: Record<NotificationType, string> = {
  newCustomer: "New customer",
  newVendor: "New vendor registration",
  newEnquiry: "New quotation request",
  newMessage: "New message from the website",
  deletionRequest: "Customer asks to delete their account",
  vendorApproved: "Vendor approved",
  vendorRejected: "Vendor not approved",
  vendorSuspended: "Vendor suspended",
  ratesSent: "Vendor sends rates to approve",
  servicesSent: "Vendor asks to change their services",
  photosSent: "Vendor sends photos to approve",
  rateApproved: "Rate approved",
  rateRejected: "Rate not approved",
  servicesApproved: "Change of services approved",
  servicesRejected: "Change of services not approved",
  photoApproved: "Photo approved",
  photoRejected: "Photo not approved",
  enquirySubmitted: "Quotation request received",
  quotationReady: "Quotation ready",
  quotationRevised: "Quotation revised",
  advanceReceived: "Payment received",
  paymentRejected: "Payment not confirmed",
  refundSent: "Refund sent",
  priceReduced: "Price reduced",
  paymentDue: "Reminder to pay",
  bookingConfirmed: "Booking confirmed",
  teamReady: "Everyone for the event is arranged",
  eventProgress: "Progress on the event day",
  eventReminder: "Reminder before the event",
  eventCompleted: "Event completed",
  bookingCancelled: "Booking cancelled",
  cancellationDeclined: "Cancellation not accepted",
  changeDeclined: "Change not possible",
  familyJoined: "Family member joined",
  dishSuggested: "Family member suggests a dish",
  suggestionAccepted: "Suggestion accepted",
  suggestionDeclined: "Suggestion not taken",
  taskAssigned: "Task given to a family member",
  reviewRequest: "Asking for a review",
  newReview: "New customer review",
  tastingApproved: "Food tasting agreed",
  tastingProposed: "Another time for a food tasting",
  tastingDeclined: "Food tasting not possible",
  tastingReminder: "Food tasting tomorrow",
  tastingRequested: "New request for a food tasting",
  tastingAccepted: "Customer accepted the tasting",
  tastingCancelled: "Customer cancelled a tasting",
  newBooking: "Quotation accepted",
  guestCountChanged: "New number of guests before a price is accepted",
  paymentSubmitted: "Customer says they have paid",
  paymentOverdue: "Payment overdue",
  changesRequested: "Customer asks for changes",
  quotationRejected: "Quotation rejected",
  renewalRequested: "Customer asks for a renewed quotation",
  cancellationRequested: "Customer asks to cancel",
  vendorAnswered: "Vendor answered",
  progressReported: "Vendor reports progress",
  newAssignment: "New request",
  priceRevisionAsked: "New price asked",
  quoteApproved: "Price approved",
  quoteDeclined: "Price not approved",
  jobConfirmed: "Work confirmed",
  jobChanged: "Another day for the work",
  assignmentCancelled: "Work cancelled",
  vendorPaid: "Vendor paid",
  jobReminder: "Reminder before the work",
};
const READERS = { owner: "To you", vendor: "To the vendor", customer: "To the customer" } as const;

const channels = (row: TemplateRow) =>
  row.inApp && row.email ? "In the panel and by email" : row.inApp ? "In the panel" : row.email ? "By email" : "Switched off";

/** Which notifications go out, how, and in what words (ADM-03, §17.1). */
export function TemplateEditor({ rows }: { rows: TemplateRow[] }) {
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {rows.map((row) => (
        <li key={row.type}>
          <details className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 p-4 [&::-webkit-details-marker]:hidden">
              <span className="flex flex-col">
                <span className="font-medium text-forest">{NAMES[row.type]}</span>
                <span className="text-small text-charcoal-muted">
                  {READERS[NOTIFICATIONS[row.type].to]}. {channels(row)}.
                </span>
              </span>
              <ChevronDownIcon className="size-5 shrink-0 text-charcoal-muted group-open:rotate-180" aria-hidden="true" />
            </summary>
            <TemplateFields row={row} />
          </details>
        </li>
      ))}
    </ul>
  );
}

function TemplateFields({ row }: { row: TemplateRow }) {
  const id = React.useId();
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: templateForm,
    defaultValues: {
      type: row.type,
      inApp: row.inApp,
      email: row.email,
      titleEn: row.title.en,
      titleBn: row.title.bn,
      bodyEn: row.body.en,
      bodyBn: row.body.bn,
    },
    action: saveTemplateAction,
  });
  const words = NOTIFICATIONS[row.type].params.map((p) => `{${p}}`).join(", ");
  return (
    <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-5 px-4 pt-1 pb-6">
      {saved ? <FormMessage tone="success">Saved.</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      {(
        [
          ["inApp", "Show in the panel"],
          ["email", "Send an email"],
        ] as const
      ).map(([name, label]) => (
        <Controller
          key={name}
          control={form.control}
          name={name}
          render={({ field }) => (
            <div className="flex min-h-11 items-center justify-between gap-4">
              <label htmlFor={`${id}-${name}`}>{label}</label>
              <Switch id={`${id}-${name}`} checked={field.value} onCheckedChange={field.onChange} />
            </div>
          )}
        />
      ))}
      <p className="text-small text-charcoal-muted">
        Leave a field empty to use the standard wording shown in it. You can use these words, and they are replaced with
        the real values: {words}
      </p>
      <Field label="Title in English" error={errorFor("titleEn")}>
        <Input placeholder={row.standard.en.title} {...form.register("titleEn")} />
      </Field>
      <Field label="Text in English" error={errorFor("bodyEn")}>
        <Textarea rows={3} placeholder={row.standard.en.body} {...form.register("bodyEn")} />
      </Field>
      <Field label="Title in Bengali" error={errorFor("titleBn")}>
        <Input lang="bn" placeholder={row.standard.bn.title} {...form.register("titleBn")} />
      </Field>
      <Field label="Text in Bengali" error={errorFor("bodyBn")}>
        <Textarea lang="bn" rows={3} placeholder={row.standard.bn.body} {...form.register("bodyBn")} />
      </Field>
      <Button type="submit" loading={busy} className="self-start">
        Save
      </Button>
    </form>
  );
}
