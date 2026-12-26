"use client";

import * as React from "react";
import { Controller } from "react-hook-form";
import { DecisionButton } from "@/components/admin/decision-button";
import { CheckField } from "@/components/admin/fields";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { formatDate } from "@/core/dates";
import { formatBp, formatINR } from "@/core/money";
import { confirmDistributionAction, prepareDistributionAction, voidDistributionAction } from "../../actions";
import type { DistributionItem } from "../../queries";
import { distributionForm } from "../../schema";

/** Works out the shares of an amount. It only makes a draft: no partner gets anything yet (PTR-04). */
export function DistributionForm() {
  const blank = { from: "", to: "", amount: null };
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: distributionForm,
    defaultValues: blank,
    action: prepareDistributionAction,
    onSuccess: () => form.reset(blank),
  });
  const day = (name: "from" | "to", label: string) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Field label={label} error={errorFor(name)} className="flex-1">
          <DatePicker value={field.value || null} onValueChange={(d) => field.onChange(d ?? "")} />
        </Field>
      )}
    />
  );
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {saved ? <FormMessage tone="success">The shares are worked out. Check them above, then confirm.</FormMessage> : null}
      <div className="flex flex-col gap-5 sm:flex-row">
        {day("from", "Profit from")}
        {day("to", "Profit up to")}
      </div>
      <Controller
        control={form.control}
        name="amount"
        render={({ field: { onChange, ...field } }) => (
          <Field label="Amount to share out" error={errorFor("amount")}>
            <MoneyInput {...field} onValueChange={onChange} />
          </Field>
        )}
      />
      {formError ? <FormMessage>{formError}</FormMessage> : null}
      <Button type="submit" loading={busy} className="self-start">
        Work out the shares
      </Button>
    </form>
  );
}

const STATUS = { draft: "Waiting for your yes", confirmed: "Shared out", void: "Void" } as const;

export function DistributionCard({ item }: { item: DistributionItem }) {
  const [sure, setSure] = React.useState(false);
  const period = `${formatDate(item.from, "en")} to ${formatDate(item.to, "en")}`;
  return (
    <article aria-label={`${formatINR(item.amountPaise)}, ${period}`} className="flex flex-col gap-4 rounded-panel border border-line bg-white p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-h4 font-semibold text-forest">{formatINR(item.amountPaise)}</h3>
        <p className="text-small font-medium">
          {STATUS[item.status]}
          {item.confirmedAt && item.status === "confirmed" ? ` on ${formatDate(item.confirmedAt, "en")}` : ""}
        </p>
        <p className="w-full text-small text-charcoal-muted">
          {period}. Net profit of these days {formatINR(item.netProfitPaise)}; not shared out before this {formatINR(item.undistributedBeforePaise)}.
        </p>
      </header>
      <ul className="flex flex-col gap-1.5">
        {item.allocations.map((a) => (
          <li key={a.partnerId} className="flex justify-between gap-4">
            <span className="wrap-anywhere">
              {a.name} <span className="text-charcoal-muted">{formatBp(a.percentBp)}</span>
            </span>
            <span className="font-medium tabular-nums">{formatINR(a.amountPaise)}</span>
          </li>
        ))}
      </ul>
      {item.voidReason ? <p className="text-small text-charcoal-muted">Reason: {item.voidReason}</p> : null}
      {item.status === "draft" && item.exceeds ? (
        <CheckField
          label="Share out more than the profit"
          help={`Only ${formatINR(item.undistributedBeforePaise)} of profit is not shared out yet. The rest would come out of the partners’ own money.`}
          value={sure}
          onValueChange={setSure}
        />
      ) : null}
      {item.status === "void" ? null : (
        <div className="flex flex-wrap gap-3">
          {item.status === "draft" ? (
            <DecisionButton
              label="Share out"
              title={`Share out ${formatINR(item.amountPaise)}?`}
              description="Each partner’s balance goes up by their share. The net profit does not change, and no money moves until you pay a partner."
              done="Shared out. The balances are up to date."
              action={() => confirmDistributionAction({ id: item.id, exceedsConfirmed: sure })}
            />
          ) : null}
          <DecisionButton
            label={item.status === "draft" ? "Discard" : "Void"}
            title={item.status === "draft" ? "Discard this draft?" : "Void this distribution?"}
            description={item.status === "draft" ? "No partner was credited. It stays in the list, marked as void." : "Every partner’s share is taken back from their balance. It stays in the list, marked as void."}
            done={item.status === "draft" ? "Discarded." : "Void. The balances are up to date."}
            reasonLabel="Reason"
            destructive
            action={(reason) => voidDistributionAction({ id: item.id, reason })}
          />
        </div>
      )}
    </article>
  );
}