"use client";

import { DecisionButton } from "@/components/admin/decision-button";
import { AskedCheck } from "@/components/admin/money-fields";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { PAYMENT_METHOD_LABELS } from "@/core/payment-methods";
import { rejectPaymentAction, verifyPaymentAction, voidPaymentAction } from "../../actions";
import { isOff, isWaiting, paymentName } from "../../constants";
import { receiptPath } from "../../paths";
import type { PaymentRow } from "../../queries";
import { verifyForm } from "../../schema";

const LINK = "inline-flex min-h-11 items-center text-forest underline underline-offset-4";

export function PaymentState({ payment }: { payment: Pick<PaymentRow, "type" | "status"> }) {
  if (isWaiting(payment)) return <StatusPill tone="pending">To check</StatusPill>;
  if (payment.status === "void") return <StatusPill tone="neutral">Void</StatusPill>;
  if (payment.status === "rejected") return <StatusPill tone="danger">Rejected</StatusPill>;
  if (payment.type === "payment") return <StatusPill tone="success">Verified</StatusPill>;
  return payment.status === "verified" ? <StatusPill tone="success">Paid back</StatusPill> : <StatusPill tone="info">Taken off the price</StatusPill>;
}

export function VoidPayment({ payment }: { payment: Pick<PaymentRow, "id" | "type" | "amountPaise" | "receiptNumber"> }) {
  const what = payment.type === "refund" ? "refund" : "payment";
  const name = `${formatINR(payment.amountPaise)}, ${payment.receiptNumber ?? what}`;
  return (
    <DecisionButton
      label={`Void this ${what}`}
      title={`Void ${name}?`}
      description="It stays in the list with your reason, and no longer counts. The status of the booking does not change by itself."
      reasonLabel="What was wrong"
      done={`The ${what} is void.`}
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

/** What a customer sent in (PAY-04). It counts only after the owner has seen the money in their own account. */
export function CheckPayment({ payment }: { payment: PaymentRow }) {
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: verifyForm,
    defaultValues: { id: payment.id, version: payment.version, sameReferenceOk: false, overpaymentOk: false },
    action: verifyPaymentAction,
  });
  const name = `${formatINR(payment.amountPaise)} from ${payment.customer || payment.bookingNumber}`;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-crisp bg-warning-bg p-3">
      <p>Look in your bank or UPI app for this amount and reference. Then decide.</p>
      <AskedCheck control={form.control as never} name="overpaymentOk" label="The amount is right" error={errorFor("overpaymentOk")} />
      <AskedCheck control={form.control as never} name="sameReferenceOk" label="It is another payment with the same reference" error={errorFor("sameReferenceOk")} />
      <FormMessage>{formError}</FormMessage>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="sm" loading={busy} aria-label={`Verify ${name}`}>
          Verify, the money is there
        </Button>
        <DecisionButton
          label="Reject"
          title={`Reject ${name}?`}
          description="It will not count. The customer is told, and reads your reason."
          reasonLabel="Reason for the customer"
          done="The payment is rejected, and the customer is told."
          destructive
          trigger={
            <Button type="button" size="sm" variant="secondary" disabled={busy} aria-label={`Reject ${name}`}>
              Reject
            </Button>
          }
          action={(reason) => rejectPaymentAction({ id: payment.id, version: payment.version, reason })}
        />
      </div>
    </form>
  );
}

/** The payments and refunds of one booking. */
export function PaymentList({ payments }: { payments: PaymentRow[] }) {
  if (payments.length === 0) return <p className="text-charcoal-muted">No payment is recorded yet.</p>;
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {payments.map((p) => {
        const off = isOff(p);
        const moved = p.type === "payment" || p.status === "verified";
        return (
          <li key={p.id} className="flex flex-col gap-3 px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              <div className="min-w-0">
                <p className={off ? "text-charcoal-muted line-through" : "font-medium"}>
                  {paymentName(p)}, {formatDate(p.date, "en")}
                </p>
                <p className="text-small wrap-anywhere text-charcoal-muted">
                  {[p.submittedBy === "customer" ? "Sent by the customer" : null, moved ? PAYMENT_METHOD_LABELS[p.method] : null, p.reference, p.receiptNumber].filter(Boolean).join(", ")}
                </p>
                {p.reason ? <p className="text-small wrap-anywhere">Reason: {p.reason}</p> : null}
                {p.notes ? <p className="text-small wrap-anywhere">{p.notes}</p> : null}
                {p.voidReason ? <p className="text-small wrap-anywhere">Why it is void: {p.voidReason}</p> : null}
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className={off ? "tabular-nums text-charcoal-muted line-through" : "font-medium tabular-nums"}>
                  {p.type === "refund" ? "−" : ""}
                  {formatINR(p.amountPaise)}
                </span>
                <PaymentState payment={p} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 empty:hidden">
              {p.receiptNumber && p.status === "verified" ? (
                <a href={receiptPath(p.id)} target="_blank" rel="noreferrer" aria-label={`Receipt ${p.receiptNumber} (opens in a new tab)`} className={LINK}>
                  Receipt
                </a>
              ) : null}
              {p.proof ? (
                <a href={p.proof} target="_blank" rel="noreferrer" aria-label="Screenshot from the customer (opens in a new tab)" className={LINK}>
                  Screenshot
                </a>
              ) : null}
              {off || isWaiting(p) ? null : <VoidPayment payment={p} />}
            </div>
            {isWaiting(p) ? <CheckPayment payment={p} /> : null}
          </li>
        );
      })}
    </ul>
  );
}
