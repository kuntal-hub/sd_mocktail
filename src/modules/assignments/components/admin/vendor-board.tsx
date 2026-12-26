"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { DecisionButton } from "@/components/admin/decision-button";
import { CheckField, CheckList, useQuickAction } from "@/components/admin/fields";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { estimatedMargin } from "@/core/finance";
import { formatBp, formatINR } from "@/core/money";
import type { ServiceKey } from "@/core/service-types";
import { localPhone } from "@/core/validation";
import type { DayClash } from "@/core/vendor-work";
import { allowedAssignmentMoves, ASSIGNMENT_STATUS_LABELS, isAcceptedAssignment, isOpenAssignment } from "@/core/workflow";
import { cn } from "@/lib/utils";
import type { CaseRecord } from "@/modules/bookings/queries";
import {
  approveCompletionAction,
  cancelAssignmentAction,
  decideQuoteAction,
  requestQuotesAction,
  sharePhoneAction,
  writeDownAnswerAction,
  writeDownQuoteAction,
} from "../../actions";
import { workKey } from "../../constants";
import type { OwnerWork, VendorCandidate, VendorRecordOfWork } from "../../queries";
import { vendorRequest } from "../../schema";
import { QuoteForm } from "../quote-form";
import { QuoteHistory } from "../quote-history";
import { UpdateList } from "../update-list";
import { WorkStatus } from "../work-status";

const CLASH: Record<DayClash["reason"], string> = {
  blocked: "Does not work on this day",
  busy: "Says they are busy",
  otherWork: "Already works for you on this day",
};

const pastText = (p: VendorRecordOfWork): string =>
  p.answered === 0 ? "No work with you yet" : `${p.completed} finished, said yes ${p.accepted} of ${p.answered} times`;

/** Everything about vendors for one booking: who is asked, their prices side by side, and who has the job. */
export function VendorBoard({ booking, work, candidates, today }: { booking: CaseRecord; work: OwnerWork[]; candidates: VendorCandidate[]; today: string }) {
  const open = work.filter((w) => isOpenAssignment(w.status) || w.status === "completed");
  const closed = work.filter((w) => !open.includes(w));
  const canAsk = !["ENQUIRY_SUBMITTED", "COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"].includes(booking.status);
  return (
    <div className="flex flex-col gap-6">
      {open.length > 0 ? (
        <ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {open.map((w) => (
            <VendorCard key={w.id} work={w} booking={booking} today={today} />
          ))}
        </ul>
      ) : (
        <p className="text-charcoal-muted">No vendor is asked yet.</p>
      )}
      {closed.length > 0 ? (
        <details className="rounded-panel border border-line bg-white">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-medium text-forest">Said no or cancelled ({closed.length})</summary>
          <ul className="divide-y divide-line border-t border-line">
            {closed.map((w) => (
              <li key={w.id} className="px-4 py-3">
                <p className="font-medium wrap-anywhere">
                  {w.vendorName}, {ASSIGNMENT_STATUS_LABELS[w.status].toLowerCase()}
                </p>
                <p className="wrap-anywhere text-charcoal-muted">{w.rejectReason ?? w.cancelReason ?? w.quotes[0]?.answer}</p>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {canAsk ? <AskVendors booking={booking} candidates={candidates} work={work} /> : null}
    </div>
  );
}

function useServiceNames(booking: CaseRecord) {
  const names = useTranslations("auth.services");
  return (key: ServiceKey) => booking.services.find((s) => workKey(s.key) === key)?.name ?? names(key);
}

const Row = ({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-4">
    <dt className="text-charcoal-muted">{label}</dt>
    <dd className={cn("text-right tabular-nums", strong && "font-medium")}>{children}</dd>
  </div>
);

/** One vendor. Every card has the same rows in the same order, so neighbours can be compared line by line. */
function VendorCard({ work, booking, today }: { work: OwnerWork; booking: CaseRecord; today: string }) {
  const name = useServiceNames(booking);
  const quote = work.quotes[0] ?? null;
  const cost = work.agreedCostPaise ?? quote?.amountPaise ?? null;
  const left = cost !== null && work.sellingPaise !== null ? estimatedMargin({ totalPaise: work.sellingPaise, taxPaise: 0 }, cost) : null;
  const { id, version, vendorName } = work;
  const waitsForMe = work.status === "quote_submitted" && quote?.status === "submitted";
  const moves = allowedAssignmentMoves(work.status, "owner");
  const hasJob = isAcceptedAssignment(work.status);
  return (
    <li className={cn("flex h-full flex-col gap-4 rounded-panel border bg-white p-4", waitsForMe ? "border-gold" : "border-line")}>
      <div className="flex flex-col items-start gap-1.5">
        <Link
          href={`/admin/vendors/${work.vendorId}`}
          prefetch={false}
          className="inline-flex min-h-11 items-center font-display text-h4 wrap-anywhere text-forest underline underline-offset-4"
        >
          {vendorName}
        </Link>
        <p className="text-small text-charcoal-muted">{work.serviceKeys.map(name).join(", ")}</p>
        <WorkStatus status={work.status}>
          {work.status === "quote_submitted" && quote?.status === "revision_requested" ? "New price asked for" : ASSIGNMENT_STATUS_LABELS[work.status]}
        </WorkStatus>
      </div>
      <dl className="flex flex-col gap-1.5">
        <Row label={work.agreedCostPaise !== null ? "Agreed cost" : "Their price"} strong>
          {cost === null ? "Not sent yet" : formatINR(cost)}
        </Row>
        <Row label="Customer pays">{work.sellingPaise !== null ? formatINR(work.sellingPaise) : work.inPackage ? "In the package price" : "No price of its own yet"}</Row>
        <Row label="Left for you" strong>
          {left === null ? (
            "Not known"
          ) : (
            <span className={left.marginPaise < 0 ? "text-danger" : "text-success"}>
              {formatINR(left.marginPaise)}
              {left.marginBp === null ? "" : ` (${formatBp(left.marginBp)})`}
            </span>
          )}
        </Row>
        <Row label="The day">
          {!booking.eventDate ? "Not fixed" : work.clash && !hasJob ? <span className="font-medium text-warning">{CLASH[work.clash]}</span> : "Nothing against it"}
        </Row>
        <Row label="Past work">{pastText(work.past)}</Row>
      </dl>
      {quote || work.updates.length > 0 ? (
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" variant="quiet" className="-ml-3 self-start" aria-label={`Details of ${vendorName}`}>
              Details{work.quotes.length > 1 ? `, ${work.quotes.length} prices` : ""}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{vendorName}</DialogTitle>
              <DialogDescription>{work.quotes.length > 0 ? "Their prices, the newest first." : "What they reported."}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-6">
              {work.quotes.length > 0 ? <QuoteHistory quotes={work.quotes} /> : null}
              {work.updates.length > 0 ? <UpdateList updates={work.updates} /> : null}
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
      <div className="mt-auto flex flex-wrap gap-2">
        {waitsForMe && quote ? (
          <>
            <DecisionButton
              label="Approve"
              title={`Approve ${formatINR(quote.amountPaise)} from ${vendorName}?`}
              description="This cost is fixed for the booking. They get the job when the booking is confirmed. Other vendors you asked stay open until you cancel them."
              done="Approved."
              trigger={<Button size="sm">Approve</Button>}
              action={() => decideQuoteAction({ id, version, decision: "approve", expectedPaise: quote.amountPaise })}
            />
            <DecisionButton
              label="Ask for a new price"
              title={`Ask ${vendorName} for a new price?`}
              description="They read what you write and can send another price."
              reasonLabel="What should change"
              done="Your message is sent."
              trigger={
                <Button size="sm" variant="secondary">
                  Ask for a new price
                </Button>
              }
              action={(note) => decideQuoteAction({ id, version, decision: "revise", note })}
            />
          </>
        ) : null}
        {work.status === "quote_submitted" ? (
          <DecisionButton
            label="Decline"
            title={`Decline the price of ${vendorName}?`}
            description="They are told, and may send another price until you cancel the request."
            reasonLabel="Reason for the vendor"
            done="Declined."
            trigger={
              <Button size="sm" variant="secondary">
                Decline
              </Button>
            }
            action={(note) => decideQuoteAction({ id, version, decision: "decline", note })}
          />
        ) : null}
        {work.hasLogin ? null : <WriteDown work={work} today={today} />}
        {work.status === "completed" && !work.completionApproved ? (
          <DecisionButton
            label="Work is fine"
            title={`Is the work of ${vendorName} finished as agreed?`}
            description="It counts as checked. The payment follows separately."
            done="Checked."
            trigger={<Button size="sm">Work is fine</Button>}
            action={() => approveCompletionAction({ id, version })}
          />
        ) : null}
        {moves.includes("cancelled") ? (
          <DecisionButton
            label={hasJob ? "Take the job back" : "Cancel the request"}
            title={`Cancel with ${vendorName}?`}
            description={hasJob ? "They lose the job and their day is free again. Find someone else for it." : "They are told that you do not need them for this event."}
            reasonLabel="Reason for the vendor"
            done="Cancelled."
            destructive
            trigger={
              <Button size="sm" variant="quiet">
                {hasJob ? "Take the job back" : "Cancel the request"}
              </Button>
            }
            action={(reason) => cancelAssignmentAction({ id, version, reason })}
          />
        ) : null}
      </div>
      {work.completionApproved ? <p className="text-small text-charcoal-muted">You checked this work.</p> : null}
      {moves.includes("cancelled") && work.hasLogin ? <PhoneSwitch work={work} phone={booking.customer.phone} /> : null}
    </li>
  );
}

function PhoneSwitch({ work, phone }: { work: OwnerWork; phone: string }) {
  const { run, busy } = useQuickAction();
  if (!phone) return null;
  return (
    <div className="border-t border-line pt-3">
      <CheckField
        label="May see the customer’s phone"
        help="Only once the booking is confirmed and they have the job."
        value={work.allowCustomerPhone}
        disabled={busy}
        onValueChange={(allow) => run(() => sharePhoneAction({ id: work.id, version: work.version, allow }))}
      />
    </div>
  );
}

/** A vendor without a login answers by phone; the owner writes it down for them. */
function WriteDown({ work, today }: { work: OwnerWork; today: string }) {
  const [open, setOpen] = React.useState(false);
  const { id, version, vendorName } = work;
  if (work.status === "requested") {
    return (
      <>
        <DecisionButton
          label="They say yes"
          title={`${vendorName} can do it?`}
          description="Next you write down their price."
          done="Written down."
          trigger={<Button size="sm">They say yes</Button>}
          action={() => writeDownAnswerAction({ id, version, accept: true })}
        />
        <DecisionButton
          label="They say no"
          title={`${vendorName} cannot do it?`}
          description="The request is closed. You can ask someone else."
          reasonLabel="Their reason"
          done="Written down."
          trigger={
            <Button size="sm" variant="secondary">
              They say no
            </Button>
          }
          action={(reason) => writeDownAnswerAction({ id, version, accept: false, reason })}
        />
      </>
    );
  }
  if (!["accepted", "quote_submitted", "quote_declined"].includes(work.status)) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={work.status === "accepted" ? "primary" : "secondary"}>
          Write down their price
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Price of {vendorName}</DialogTitle>
          <DialogDescription>As they told you. The log says that you wrote it down.</DialogDescription>
        </DialogHeader>
        <QuoteForm id={id} version={version} last={work.quotes[0] ?? null} today={today} action={writeDownQuoteAction} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

const UNITS = { FIXED: "fixed", PER_PERSON: "per person", PER_PLATE: "per plate", PER_UNIT: "each", PER_HOUR: "per hour", PER_DAY: "per day", PER_TRIP: "per trip" } as const;

/** Sends the same question to several vendors at once (WF-07). */
function AskVendors({ booking, candidates, work }: { booking: CaseRecord; candidates: VendorCandidate[]; work: OwnerWork[] }) {
  const name = useServiceNames(booking);
  const [open, setOpen] = React.useState(false);
  const keys = [...new Set(booking.services.map((s) => workKey(s.key)))];
  const first = booking.services.filter((s) => s.fulfilment !== "in_house").map((s) => workKey(s.key));
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: vendorRequest,
    defaultValues: { bookingId: booking.id, vendorIds: [], serviceKeys: first.length === 1 ? first : [], message: "" },
    action: requestQuotesAction,
    onSuccess: () => {
      setOpen(false);
      form.reset();
    },
  });
  if (!open) {
    return (
      <Button variant={work.length === 0 ? "primary" : "secondary"} className="self-start" onClick={() => setOpen(true)}>
        {work.length === 0 ? "Ask vendors for a price" : "Ask more vendors"}
      </Button>
    );
  }
  const services = form.watch("serviceKeys");
  const chosen = form.watch("vendorIds");
  const asked = (id: string) => work.some((w) => w.vendorId === id && isOpenAssignment(w.status) && w.serviceKeys.some((k) => services.includes(k)));
  const fitting = candidates.filter((c) => services.some((k) => c.serviceKeys.includes(k)));
  const set = (vendorIds: string[]) => form.setValue("vendorIds", vendorIds, { shouldValidate: form.formState.isSubmitted });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-6 rounded-panel border border-line bg-white p-4 sm:p-6">
      <h3 className="font-display text-h4 text-forest">Ask vendors for a price</h3>
      <div>
        <CheckList
          legend="What do you need?"
          options={keys.map((k) => ({ id: k, name: name(k) }))}
          value={services}
          onValueChange={(v) => {
            form.setValue("serviceKeys", v as ServiceKey[], { shouldValidate: form.formState.isSubmitted });
            set(chosen.filter((id) => candidates.some((c) => c.id === id && c.serviceKeys.some((k) => v.includes(k)))));
          }}
        />
        {errorFor("serviceKeys") ? (
          <p role="alert" className="text-small font-medium text-danger">
            {errorFor("serviceKeys")}
          </p>
        ) : null}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 font-medium">Who do you want to ask?</legend>
        {services.length === 0 ? (
          <p className="text-charcoal-muted">Choose a service first.</p>
        ) : fitting.length === 0 ? (
          <p className="text-charcoal-muted">
            No approved vendor offers this yet.{" "}
            <Link href="/admin/vendors/new" prefetch={false} className="text-forest underline underline-offset-4">
              Add a vendor
            </Link>
          </p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {fitting.map((c) => {
              const off = asked(c.id);
              const warnings = [c.clash ? CLASH[c.clash] : null, c.inZone === false ? "Does not serve this zone" : null].filter(Boolean);
              return (
                <li key={c.id} className="flex items-start gap-3 py-3">
                  <Checkbox
                    id={`vendor-${c.id}`}
                    className="mt-1"
                    checked={chosen.includes(c.id)}
                    disabled={off}
                    onCheckedChange={(on) => set(on === true ? [...chosen, c.id] : chosen.filter((id) => id !== c.id))}
                  />
                  <div className="min-w-0">
                    <label htmlFor={`vendor-${c.id}`} className="font-medium wrap-anywhere">
                      {c.name}
                    </label>
                    <p className="text-small text-charcoal-muted">
                      {[off ? "Already asked" : null, pastText(c.past), c.areas, c.hasLogin ? null : `No login, call ${localPhone(c.phone)}`].filter(Boolean).join(". ")}
                    </p>
                    {c.rates.length > 0 ? (
                      <p className="text-small text-charcoal-muted tabular-nums">
                        {c.rates
                          .filter((r) => services.includes(r.serviceKey))
                          .slice(0, 3)
                          .map((r) => `${r.title}: ${formatINR(r.ratePaise)} ${UNITS[r.unit]}`)
                          .join(". ")}
                      </p>
                    ) : null}
                    {warnings.length > 0 ? <p className="text-small font-medium text-warning">{warnings.join(". ")}</p> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {errorFor("vendorIds") ? (
          <p role="alert" className="text-small font-medium text-danger">
            {errorFor("vendorIds")}
          </p>
        ) : null}
      </fieldset>
      <Field
        label="Message"
        optional
        help="They see the event, the day, the place, the number of guests and the customer’s first name. No prices."
        error={errorFor("message")}
      >
        <Textarea rows={3} {...form.register("message")} />
      </Field>
      <FormMessage>{formError}</FormMessage>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {chosen.length > 1 ? `Ask ${chosen.length} vendors` : "Send the request"}
        </Button>
        <Button type="button" variant="quiet" disabled={busy} onClick={() => setOpen(false)}>
          Back
        </Button>
      </div>
    </form>
  );
}
