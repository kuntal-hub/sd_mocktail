"use client";

import Link from "next/link";
import * as React from "react";
import { DecisionButton } from "@/components/admin/decision-button";
import { MovedFields } from "@/components/admin/money-fields";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatDate } from "@/core/dates";
import { COMMISSION_BASE_LABELS } from "@/core/finance";
import { formatBp, formatINR } from "@/core/money";
import { PAYMENT_METHOD_LABELS } from "@/core/payment-methods";
import { markCommissionPaidAction, voidCommissionAction } from "../../actions";
import type { CommissionRow } from "../../queries";
import { commissionPaidForm } from "../../schema";

/** Commissions with what can be done with each. `withBooking` adds the booking, for lists across bookings. */
export function CommissionList({ rows, today, withBooking = false }: { rows: CommissionRow[]; today: string; withBooking?: boolean }) {
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {rows.map((r) => {
        const off = r.status === "void";
        const terms = r.rateBp !== null && r.base && r.basePaise !== null ? `${formatBp(r.rateBp)} of ${formatINR(r.basePaise)} (${COMMISSION_BASE_LABELS[r.base].toLowerCase()})` : null;
        return (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0">
              <p className={off ? "text-charcoal-muted line-through" : "font-medium wrap-anywhere"}>
                {r.direction === "payable" ? "To" : "From"} {r.party}
              </p>
              {withBooking ? (
                <Link href={`/admin/bookings/${r.bookingId}#commissions`} prefetch={false} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4 tabular-nums">
                  {r.bookingNumber}
                </Link>
              ) : null}
              <p className="text-small wrap-anywhere text-charcoal-muted">
                {[
                  r.isReferral ? "Referral reward" : null,
                  terms,
                  r.status === "due" && r.dueDate ? `due by ${formatDate(r.dueDate, "en")}` : null,
                  r.paidOn ? `${r.direction === "payable" ? "paid" : "received"} on ${formatDate(r.paidOn, "en")}` : null,
                  r.method ? PAYMENT_METHOD_LABELS[r.method] : null,
                  r.reference,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              {r.notes ? <p className="text-small wrap-anywhere">{r.notes}</p> : null}
              {r.voidReason ? <p className="text-small wrap-anywhere">Why it is void: {r.voidReason}</p> : null}
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className={off ? "tabular-nums text-charcoal-muted line-through" : "font-medium tabular-nums"}>{formatINR(r.amountPaise)}</span>
              {off ? (
                <StatusPill tone="neutral">Void</StatusPill>
              ) : r.status === "paid" ? (
                <StatusPill tone="success">{r.direction === "payable" ? "Paid" : "Received"}</StatusPill>
              ) : (
                <StatusPill tone={r.overdue ? "danger" : "pending"}>{r.overdue ? "Overdue" : r.direction === "payable" ? "To pay" : "To receive"}</StatusPill>
              )}
              {off ? null : (
                <span className="flex flex-wrap justify-end">
                  {r.status === "due" ? <MarkPaid row={r} today={today} /> : null}
                  <DecisionButton
                    label="Void this commission"
                    title={`Void ${formatINR(r.amountPaise)}, ${r.party}?`}
                    description="It stays in the list with your reason, and no longer counts in the profit."
                    reasonLabel="What was wrong"
                    done="The commission is void."
                    destructive
                    trigger={
                      <Button size="sm" variant="quiet" aria-label={`Void ${formatINR(r.amountPaise)}, ${r.party}`}>
                        Void
                      </Button>
                    }
                    action={(reason) => voidCommissionAction({ id: r.id, reason })}
                  />
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function MarkPaid({ row, today }: { row: CommissionRow; today: string }) {
  const [open, setOpen] = React.useState(false);
  const label = row.direction === "payable" ? "Mark as paid" : "Mark as received";
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: commissionPaidForm,
    defaultValues: { id: row.id, version: row.version, paidOn: today, method: "" as never, reference: "" },
    action: markCommissionPaidAction,
    onSuccess: () => setOpen(false),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="quiet" aria-label={`${label}: ${formatINR(row.amountPaise)}, ${row.party}`}>
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {formatINR(row.amountPaise)}, {row.party}. From this day it counts in the cash flow. The profit already has it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <MovedFields control={form.control as never} errorFor={errorFor as never} dayLabel={row.direction === "payable" ? "Paid on" : "Received on"} today={today} />
          <FormMessage>{formError}</FormMessage>
          <Button type="submit" loading={busy} className="self-start">
            {label}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
