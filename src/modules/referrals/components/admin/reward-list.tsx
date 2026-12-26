"use client";

import Link from "next/link";
import * as React from "react";
import { DecisionButton } from "@/components/admin/decision-button";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { StatusPill } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { approveRewardAction, rejectRewardAction } from "../../actions";
import type { ReferralRow, RewardState } from "../../queries";

const STATES: Record<RewardState, { label: string; tone: "warning" | "success" | "neutral" | "info" }> = {
  waiting: { label: "Waiting for the friend’s event", tone: "info" },
  checking: { label: "To decide", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Refused", tone: "neutral" },
};
const LINK = "wrap-anywhere text-forest underline underline-offset-4";

export function RewardList({ rows }: { rows: ReferralRow[] }) {
  return (
    <ul className="flex max-w-3xl flex-col gap-4">
      {rows.map((r) => (
        <li key={`${r.id}${r.version}`} className="flex flex-col gap-3 rounded-panel border border-line bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-medium">
              <Link href={`/admin/customers/${r.referrer.id}`} prefetch={false} className={LINK}>
                {r.referrer.name}
              </Link>{" "}
              told{" "}
              <Link href={`/admin/customers/${r.friend.id}`} prefetch={false} className={LINK}>
                {r.friend.name}
              </Link>
            </p>
            <StatusPill tone={STATES[r.state].tone}>{STATES[r.state].label}</StatusPill>
          </div>
          <p className="text-charcoal-muted">
            {formatINR(r.rewardPaise)}, {r.kind === "payout" ? "paid to them" : "off a booking of theirs"}. Code used on {formatDate(r.since, "en")}.
            {r.rejectReason ? ` Reason: ${r.rejectReason}` : ""}
          </p>
          {r.state === "checking" ? <Decision row={r} /> : null}
        </li>
      ))}
    </ul>
  );
}

function Decision({ row }: { row: ReferralRow }) {
  const [bookingId, setBookingId] = React.useState(row.bookings.length === 1 ? row.bookings[0]!.id : "");
  const amount = formatINR(row.rewardPaise);
  const cheaper = row.kind === "discount";
  return (
    <div className="flex flex-col gap-4">
      {cheaper && row.bookings.length === 0 ? (
        <p>They have no open booking with at least {amount} to pay. Approve it once they have one.</p>
      ) : null}
      {cheaper && row.bookings.length > 0 ? (
        <Field label="Booking that becomes cheaper" className="max-w-md">
          <ChoiceSelect value={bookingId} onValueChange={setBookingId} options={row.bookings.map((b) => ({ value: b.id, label: b.label }))} placeholder="Choose one" />
        </Field>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {cheaper && !bookingId ? null : (
          <DecisionButton
            label="Approve"
            title={`Approve a reward of ${amount}?`}
            description={
              cheaper
                ? "The price of the chosen booking goes down by this amount, and the customer is told."
                : "It is written down as a commission you owe on the friend’s booking. Mark it as paid there when you have paid it."
            }
            done="Approved. It is in the accounts once."
            action={() => approveRewardAction({ id: row.id, version: row.version, bookingId: cheaper ? bookingId : "" })}
          />
        )}
        <DecisionButton
          label="Refuse"
          title="Refuse this reward?"
          description="The customer sees that there is no reward for this friend, but not your reason."
          done="Refused."
          reasonLabel="Reason, only for you"
          destructive
          action={(reason) => rejectRewardAction({ id: row.id, version: row.version, reason })}
        />
      </div>
    </div>
  );
}
