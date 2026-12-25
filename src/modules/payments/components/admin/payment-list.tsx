"use client";

import { DecisionButton } from "@/components/admin/decision-button";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { PAYMENT_METHOD_LABELS } from "@/core/payment-methods";
import { voidPaymentAction } from "../../actions";
import { PAYMENT_KIND_LABELS } from "../../constants";
import type { PaymentRow } from "../../queries";

export function VoidPayment({ payment }: { payment: Pick<PaymentRow, "id" | "amountPaise" | "receiptNumber"> }) {
  const name = `${formatINR(payment.amountPaise)}, ${payment.receiptNumber ?? "no number"}`;
  return (
    <DecisionButton
      label="Void this payment"
      title={`Void ${name}?`}
      description="It stays in the list with your reason, and no longer counts. The status of the booking does not change by itself."
      reasonLabel="What was wrong"
      done="The payment is void."
      destructive
      trigger={
        <Button size="sm" variant="quiet" className="-ml-3" aria-label={`Void ${name}`}>
          Void
        </Button>
      }
      action={(reason) => voidPaymentAction({ id: payment.id, reason })}
    />
  );
}

/** The payments of one booking. */
export function PaymentList({ payments }: { payments: PaymentRow[] }) {
  if (payments.length === 0) return <p className="text-charcoal-muted">No payment is recorded yet.</p>;
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {payments.map((p) => {
        const off = p.status === "void" || p.status === "rejected";
        return (
          <li key={p.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3">
            <div className="min-w-0">
              <p className={off ? "text-charcoal-muted line-through" : "font-medium"}>
                {p.kind ? PAYMENT_KIND_LABELS[p.kind] : "Refund"}, {formatDate(p.date, "en")}
              </p>
              <p className="text-small wrap-anywhere text-charcoal-muted">
                {[PAYMENT_METHOD_LABELS[p.method], p.reference, p.receiptNumber].filter(Boolean).join(", ")}
              </p>
              {p.notes ? <p className="text-small wrap-anywhere">{p.notes}</p> : null}
              {p.voidReason ? <p className="text-small wrap-anywhere">Why it is void: {p.voidReason}</p> : null}
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className={off ? "tabular-nums text-charcoal-muted line-through" : "font-medium tabular-nums"}>{formatINR(p.amountPaise)}</span>
              {off ? <StatusPill tone="neutral">Void</StatusPill> : <VoidPayment payment={p} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
