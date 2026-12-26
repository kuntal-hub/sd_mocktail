"use client";

import { Controller, useWatch } from "react-hook-form";
import { DecisionButton } from "@/components/admin/decision-button";
import { AmountField, AskedCheck, MovedFields } from "@/components/admin/money-fields";
import { ChoiceSelect, optionsFrom } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/toggle-group";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { PAYMENT_METHOD_LABELS } from "@/core/payment-methods";
import { cn } from "@/lib/utils";
import { recordVendorPaymentAction, settleVendorAction, voidVendorPaymentAction } from "../../actions";
import { VENDOR_PAYMENT_KIND_LABELS, VENDOR_PAYMENT_KINDS } from "../../constants";
import type { OwnerVendorPaymentRow, VendorAccount } from "../../queries";
import { settleVendorForm, vendorPaymentForm } from "../../schema";

/** What each vendor of a booking costs and has been paid (PAY-07). Paying them is never an expense. */
export function VendorAccounts({ accounts, today }: { accounts: VendorAccount[]; today: string }) {
  if (accounts.length === 0) return <p className="text-charcoal-muted">No vendor has an agreed price for this booking yet.</p>;
  return (
    <ul className="flex flex-col gap-6">
      {accounts.map((a) => (
        <Account key={a.assignmentId} account={a} today={today} />
      ))}
    </ul>
  );
}

function Account({ account, today }: { account: VendorAccount; today: string }) {
  const back = account.duePaise < 0;
  const rows = [
    { label: account.fellThrough ? "Agreed before it was cancelled" : "Agreed cost", paise: account.agreedCostPaise },
    ...(account.fellThrough ? [{ label: account.settledCostPaise === null ? "Counts now: what they were paid" : "What they keep", paise: account.costPaise }] : []),
    { label: "Paid", paise: account.paidPaise },
    { label: back ? "They owe you" : "Still to pay", paise: Math.abs(account.duePaise), strong: true, bad: back },
  ];
  return (
    <li className="rounded-panel border border-line bg-white">
      <div className="flex flex-col gap-3 p-4">
        <h3 className="font-medium wrap-anywhere">{account.vendorName}</h3>
        <dl className="flex flex-col gap-1">
          {rows.map((r) => (
            <div key={r.label} className={cn("flex justify-between gap-4", r.strong && "font-medium", r.bad && "text-danger")}>
              <dt>{r.label}</dt>
              <dd className="tabular-nums">{formatINR(r.paise)}</dd>
            </div>
          ))}
        </dl>
      </div>
      {account.payments.length > 0 ? (
        <ul className="divide-y divide-line border-t border-line">
          {account.payments.map((p) => (
            <PaymentLine key={p.id} payment={p} vendorName={account.vendorName} />
          ))}
        </ul>
      ) : null}
      {account.fellThrough ? (
        <details className="border-t border-line">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-medium text-forest">Settle what they keep</summary>
          <div className="border-t border-line p-4">
            <SettleForm account={account} />
          </div>
        </details>
      ) : null}
      <details className="border-t border-line">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-medium text-forest">Record money to or from {account.vendorName}</summary>
        <div className="border-t border-line p-4">
          <VendorPaymentForm account={account} today={today} />
        </div>
      </details>
    </li>
  );
}

function PaymentLine({ payment: p, vendorName }: { payment: OwnerVendorPaymentRow; vendorName: string }) {
  const off = p.status === "void";
  const name = `${p.number}, ${formatINR(p.amountPaise)} ${p.type === "return" ? "from" : "to"} ${vendorName}`;
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3">
      <div className="min-w-0">
        <p className={off ? "text-charcoal-muted line-through" : "font-medium"}>
          {p.type === "return" ? "Given back" : VENDOR_PAYMENT_KIND_LABELS[p.kind ?? "partial"]}, {formatDate(p.date, "en")}
        </p>
        <p className="text-small wrap-anywhere text-charcoal-muted">{[PAYMENT_METHOD_LABELS[p.method], p.reference, p.number].filter(Boolean).join(", ")}</p>
        {p.notes ? <p className="text-small wrap-anywhere">{p.notes}</p> : null}
        {p.voidReason ? <p className="text-small wrap-anywhere">Why it is void: {p.voidReason}</p> : null}
      </div>
      <div className="flex flex-col items-end gap-1">
        <span className={off ? "tabular-nums text-charcoal-muted line-through" : "font-medium tabular-nums"}>
          {p.type === "return" ? "−" : ""}
          {formatINR(p.amountPaise)}
        </span>
        {off ? (
          <StatusPill tone="neutral">Void</StatusPill>
        ) : (
          <DecisionButton
            label="Void this payment"
            title={`Void ${name}?`}
            description="It stays in the list with your reason, and no longer counts. The vendor no longer sees it."
            reasonLabel="What was wrong"
            done="The payment is void."
            destructive
            trigger={
              <Button size="sm" variant="quiet" aria-label={`Void ${name}`}>
                Void
              </Button>
            }
            action={(reason) => voidVendorPaymentAction({ id: p.id, reason })}
          />
        )}
      </div>
    </li>
  );
}

function VendorPaymentForm({ account, today }: { account: VendorAccount; today: string }) {
  const once = useRequestKey();
  const blank = () => ({
    assignmentId: account.assignmentId,
    type: account.duePaise < 0 ? ("return" as const) : ("payment" as const),
    kind: account.paidPaise > 0 ? ("partial" as const) : ("advance" as const),
    amount: null,
    paidOn: today,
    method: "" as never,
    reference: "",
    notes: "",
    overAgreedOk: false,
  });
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: vendorPaymentForm,
    defaultValues: blank(),
    action: (values) => once((key) => recordVendorPaymentAction(key, values)),
    onSuccess: () => form.reset(blank()),
  });
  const isPayment = useWatch({ control: form.control, name: "type" }) === "payment";
  const shared = { control: form.control as never, errorFor: errorFor as never };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">Saved.</FormMessage> : null}
      <Controller
        control={form.control}
        name="type"
        render={({ field }) => (
          <SegmentedControl
            aria-label="Which way the money went"
            className="self-start"
            value={field.value}
            onValueChange={(next) => {
              field.onChange(next);
              form.clearErrors();
            }}
          >
            <SegmentedControlItem value="payment">You paid them</SegmentedControlItem>
            <SegmentedControlItem value="return">They gave back</SegmentedControlItem>
          </SegmentedControl>
        )}
      />
      <AmountField {...shared} label="Amount" help={isPayment ? `Still to pay: ${formatINR(Math.max(0, account.duePaise))}` : `Paid to them so far: ${formatINR(account.paidPaise)}`} />
      {isPayment ? (
        <Controller
          control={form.control}
          name="kind"
          render={({ field }) => (
            <Field label="What it is" error={errorFor("kind")}>
              <ChoiceSelect value={field.value} onValueChange={field.onChange} options={optionsFrom(VENDOR_PAYMENT_KINDS, VENDOR_PAYMENT_KIND_LABELS)} />
            </Field>
          )}
        />
      ) : null}
      <MovedFields {...shared} dayLabel={isPayment ? "Paid on" : "Given back on"} today={today} />
      <Field label="Note" optional help="Only you see this." error={errorFor("notes")}>
        <Input {...form.register("notes")} />
      </Field>
      <AskedCheck control={form.control as never} name="overAgreedOk" label="Pay more than agreed" error={errorFor("overAgreedOk")} />
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {isPayment ? "Record vendor payment" : "Record returned money"}
      </Button>
    </form>
  );
}

/** After a cancellation: the part of the agreed cost that the vendor may keep (§16.2). */
function SettleForm({ account }: { account: VendorAccount }) {
  const save = useVersionedSave(account.version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: settleVendorForm,
    defaultValues: { assignmentId: account.assignmentId, version: account.version, amount: account.settledCostPaise },
    action: (values) => save((version) => settleVendorAction({ ...values, version })),
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">Saved.</FormMessage> : null}
      <Controller
        control={form.control}
        name="amount"
        render={({ field: { onChange, ...field } }) => (
          <Field label="What they keep" help={`Write 0 if they keep nothing. At most ${formatINR(account.agreedCostPaise)}.`} error={errorFor("amount")}>
            <MoneyInput {...field} onValueChange={onChange} />
          </Field>
        )}
      />
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        Save
      </Button>
    </form>
  );
}
