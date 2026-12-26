"use client";

import Link from "next/link";
import type * as React from "react";
import { Controller, useWatch } from "react-hook-form";
import { DecisionButton } from "@/components/admin/decision-button";
import { AskedCheck, MovedFields } from "@/components/admin/money-fields";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker, TimePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, formatTime } from "@/core/dates";
import { formatINR } from "@/core/money";
import { answerToTasting, type TastingStatus } from "@/core/tastings";
import { localPhone } from "@/core/validation";
import { answerTastingAction, completeTastingAction, declineTastingAction, recordTastingChargeAction } from "../../actions";
import type { TastingRow } from "../../queries";
import { tastingAnswer, tastingPaid } from "../../schema";

const STATUS: Record<TastingStatus, { label: string; tone: StatusTone }> = {
  requested: { label: "Waiting for you", tone: "warning" },
  proposed: { label: "Waiting for the customer", tone: "pending" },
  approved: { label: "Agreed", tone: "success" },
  declined: { label: "Declined", tone: "neutral" },
  completed: { label: "Done", tone: "neutral" },
  cancelled: { label: "Cancelled by the customer", tone: "neutral" },
};
const LINK = "text-forest underline underline-offset-4";
const slotText = (s: { date: string; time: string }) => `${formatDate(s.date, "en", "full")}, ${formatTime(s.time, "en")}`;

/** One tasting with what the owner can do now (TST-02, TST-04). */
export function TastingCard({ item, today }: { item: TastingRow; today: string }) {
  const status = STATUS[item.status];
  const open = item.status === "requested" || item.status === "proposed" || item.status === "approved";
  const ref = { id: item.id, version: item.version };
  const mayCharge = (item.status === "approved" || item.status === "completed") && !item.paymentId && (item.chargePaise ?? 0) > 0;
  const charge =
    item.chargePaise === null
      ? "Not decided"
      : item.chargePaise === 0
        ? "None"
        : `${formatINR(item.chargePaise)}, ${item.deducted ? "taken off the final bill" : "on top of the final bill"}`;
  return (
    <li className="flex flex-col items-start gap-3 rounded-panel border border-line bg-white p-4 sm:p-5">
      <StatusPill tone={status.tone}>{status.label}</StatusPill>
      <div>
        <h3 className="font-display text-h4 wrap-anywhere text-forest">
          {item.customer.name || "Deleted customer"}, {slotText(item)}
        </h3>
        {item.proposed ? <p className="font-medium">You proposed {slotText(item.proposed)}</p> : null}
      </div>
      <dl className="flex w-full flex-col gap-2">
        <Fact label="Kitchen">
          {item.vendor ? (
            <>
              <Link href={`/admin/vendors/${item.vendor.id}`} prefetch={false} className={LINK}>
                {item.vendor.name}
              </Link>
              {item.vendor.phone ? `, ${localPhone(item.vendor.phone)}` : ""}. Arrange it with them yourself; this app does not tell them.
            </>
          ) : (
            "Ours"
          )}
        </Fact>
        <Fact label="People">{item.participants}</Fact>
        {item.dishes.length > 0 ? <Fact label="To try">{item.dishes.map((d) => d.en).join(", ")}</Fact> : null}
        {item.note ? <Fact label="They wrote">{item.note}</Fact> : null}
        {item.booking ? (
          <Fact label="Booking">
            <Link href={`/admin/bookings/${item.booking.id}`} prefetch={false} className={LINK}>
              {item.booking.event.en}, {item.booking.number}
            </Link>
          </Fact>
        ) : null}
        <Fact label="Charge">
          {charge}
          {item.paymentId ? ". Paid." : ""}
        </Fact>
        {item.answer ? <Fact label="You wrote">{item.answer}</Fact> : null}
      </dl>
      {item.warnings.length > 0 ? <p className="font-medium text-warning">{item.warnings.join(" ")}</p> : null}
      <div className="flex flex-wrap gap-3 empty:hidden">
        {item.customer.phone ? (
          <Button asChild variant="secondary">
            <a href={`tel:${item.customer.phone}`}>Call {localPhone(item.customer.phone)}</a>
          </Button>
        ) : null}
        {item.status === "approved" && item.date <= today ? (
          <DecisionButton label="They came" title="Was the tasting held?" description="It moves to the finished ones." done="Marked as done." secondary action={() => completeTastingAction(ref)} />
        ) : null}
        {open && !item.paymentId ? (
          <DecisionButton
            label="Decline"
            title="Decline this tasting?"
            description="The customer reads your reason."
            reasonLabel="Reason for the customer"
            done="The customer is told."
            destructive
            action={(reason) => declineTastingAction({ ...ref, reason })}
          />
        ) : null}
      </div>
      {open ? (
        <Fold title={item.status === "requested" ? "Answer" : item.paymentId ? "Change the time" : "Change the time or the charge"} open={item.status === "requested"}>
          <AnswerForm item={item} today={today} />
        </Fold>
      ) : null}
      {mayCharge ? (
        <Fold title="Record the charge" open={item.status === "completed"}>
          {item.bookings.length > 0 ? <ChargeForm item={item} today={today} /> : <NoBooking />}
        </Fold>
      ) : null}
    </li>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 sm:grid-cols-[9rem_1fr]">
      <dt className="text-charcoal-muted">{label}</dt>
      <dd className="wrap-anywhere whitespace-pre-line">{children}</dd>
    </div>
  );
}

function Fold({ title, open, children }: { title: string; open: boolean; children: React.ReactNode }) {
  return (
    <details className="w-full rounded-panel border border-line" open={open}>
      <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-medium text-forest">{title}</summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}

function NoBooking() {
  return (
    <p>
      Money is always kept with a booking, and this customer has no open one. First{" "}
      <Link href="/admin/enquiries/new" className={LINK}>
        write down their request
      </Link>
      .
    </p>
  );
}

/** Their own time and no more than they were told is a yes; everything else they have to accept first. */
function AnswerForm({ item, today }: { item: TastingRow; today: string }) {
  const start = item.proposed ?? item;
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: tastingAnswer,
    defaultValues: { id: item.id, version: item.version, date: start.date, time: start.time, charge: item.chargePaise, note: item.answer ?? "" },
    action: answerTastingAction,
  });
  const [date, time, charge] = useWatch({ control: form.control, name: ["date", "time", "charge"] });
  const outcome = answerToTasting({ date: item.date, time: item.time, chargePaise: item.agreedChargePaise }, { date, time, chargePaise: charge ?? 0 });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="date"
          render={({ field }) => (
            <Field label="Day" error={errorFor("date")}>
              <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} min={today} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="time"
          render={({ field }) => (
            <Field label="Time" error={errorFor("time")}>
              <TimePicker value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")} />
            </Field>
          )}
        />
      </div>
      <Controller
        control={form.control}
        name="charge"
        render={({ field: { onChange, ...field } }) => (
          <Field label="Charge" help="Write 0 if it costs nothing." error={errorFor("charge")}>
            <MoneyInput {...field} onValueChange={onChange} />
          </Field>
        )}
      />
      <Field label="Message to the customer" optional help="For example where to come." error={errorFor("note")}>
        <Textarea rows={2} {...form.register("note")} />
      </Field>
      <p className="text-small text-charcoal-muted">
        {outcome === "approved" ? "The customer already said yes to this, so it is agreed at once." : "The customer has not said yes to this time or this charge, so they have to agree first."}
      </p>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {outcome === "approved" ? "Agree" : "Propose this"}
      </Button>
    </form>
  );
}

function ChargeForm({ item, today }: { item: TastingRow; today: string }) {
  const once = useRequestKey();
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: tastingPaid,
    defaultValues: {
      id: item.id,
      version: item.version,
      bookingId: item.bookings.find((b) => b.id === item.booking?.id)?.id ?? (item.bookings.length === 1 ? item.bookings[0]!.id : ""),
      amount: item.chargePaise,
      paidOn: today,
      method: "" as never,
      reference: "",
      sameReferenceOk: false,
    },
    action: (values) => once((key) => recordTastingChargeAction(key, values)),
  });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <p>
        <span className="font-medium">{formatINR(item.chargePaise ?? 0)}</span>{" "}
        {item.deducted ? "counts towards what they pay for the event." : "is added to their bill and marked as paid, so what they owe for the event stays the same."} They get a receipt.
      </p>
      <Controller
        control={form.control}
        name="bookingId"
        render={({ field }) => (
          <Field label="Booking" error={errorFor("bookingId")}>
            <ChoiceSelect value={field.value} onValueChange={field.onChange} placeholder="Choose one" options={item.bookings.map((b) => ({ value: b.id, label: `${b.event.en}, ${b.number}` }))} />
          </Field>
        )}
      />
      <MovedFields control={form.control as never} errorFor={errorFor as never} dayLabel="Received on" today={today} />
      <AskedCheck control={form.control as never} name="sameReferenceOk" label="It is another payment with the same reference" error={errorFor("sameReferenceOk")} />
      <FormMessage>{formError ?? errorFor("amount")}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        Record verified payment
      </Button>
    </form>
  );
}
