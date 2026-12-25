"use client";

import Link from "next/link";
import { DecisionButton } from "@/components/admin/decision-button";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime } from "@/core/dates";
import { formatINR } from "@/core/money";
import { isCancelledStatus } from "@/core/workflow";
import { declineChangeAction } from "@/modules/bookings/actions";
import { CHANGE_KIND_NAMES } from "@/modules/bookings/constants";
import type { CaseRecord, ChangeRow } from "@/modules/bookings/queries";
import type { RevisionRow } from "../../queries";
import { StartQuotation } from "./owner-buttons";
import { RevisionPill } from "./revision-pill";

/** The quotations of one booking and the button for the next one. */
export function BookingQuotations({ booking, revisions }: { booking: CaseRecord; revisions: RevisionRow[] }) {
  const shown = revisions.filter((r) => r.status !== "discarded");
  const draft = shown.find((r) => r.status === "draft");
  const agreed = booking.agreedPaise !== null;
  const open = !isCancelledStatus(booking.status) && booking.status !== "COMPLETED" && booking.status !== "IN_PROGRESS";
  return (
    <div className="flex flex-col gap-4">
      {shown.length > 0 ? (
        <ul className="divide-y divide-line rounded-panel border border-line bg-white">
          {shown.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
              <Link href={`/admin/quotations/${r.id}`} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4 tabular-nums">
                {r.number}
              </Link>
              <span className="flex flex-wrap items-center gap-3 tabular-nums">
                {r.totalPaise === null ? "Not priced yet" : formatINR(r.totalPaise)}
                <RevisionPill status={r.status} />
              </span>
              {r.status === "sent" && r.validUntil ? <span className="w-full text-small text-charcoal-muted">Can be accepted until {formatDate(r.validUntil, "en")}.</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-charcoal-muted">No price was offered yet.</p>
      )}
      {open ? (
        draft ? (
          <Button asChild className="self-start">
            <Link href={`/admin/quotations/${draft.id}`}>Go on with {draft.number}</Link>
          </Button>
        ) : (
          <StartQuotation bookingId={booking.id} className="self-start" variant={agreed ? "secondary" : "primary"}>
            {agreed ? "Offer a changed price" : shown.length > 0 ? "Make a new revision" : "Prepare a quotation"}
          </StartQuotation>
        )
      ) : null}
      {open && agreed ? <p className="text-small text-charcoal-muted">The agreed price stays as it is until the customer accepts a changed one.</p> : null}
    </div>
  );
}

const CHANGE_STATUS = { open: "Waiting for you", quoted: "New price sent", accepted: "Accepted", declined: "Declined" } as const;

/** What the customer wants to change after the price was agreed (IMP-07). */
export function BookingChanges({ booking, changes }: { booking: CaseRecord; changes: ChangeRow[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {changes.map((c) => (
        <li key={c.id} className="flex flex-col gap-3 rounded-panel border border-line bg-white p-4">
          <div>
            <p className="font-medium">
              {CHANGE_KIND_NAMES[c.kind]}
              {c.guests ? `: ${c.guests}` : ""}
            </p>
            <p className="whitespace-pre-line wrap-anywhere">{c.note}</p>
            <p className="text-small text-charcoal-muted">
              {formatDateTime(new Date(c.at), "en")}. {CHANGE_STATUS[c.status]}.{c.answer ? ` You wrote: ${c.answer}` : ""}
            </p>
          </div>
          {c.status === "open" ? (
            <div className="flex flex-wrap gap-3">
              <StartQuotation bookingId={booking.id} changeRequestId={c.id} size="sm">
                Offer a price for it
              </StartQuotation>
              <DecisionButton
                label="It cannot be done"
                title="Tell them it cannot be done?"
                description="The booking stays as it was agreed. The customer reads what you write."
                reasonLabel="Your answer to the customer"
                done="Your answer is sent."
                secondary
                trigger={
                  <Button size="sm" variant="secondary">
                    It cannot be done
                  </Button>
                }
                action={async (answer) => declineChangeAction({ id: c.id, answer })}
              />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
