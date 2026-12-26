import { formatBp, formatINR } from "@/core/money";
import { cn } from "@/lib/utils";
import type { CaseMoney } from "../../money";

/** Where the money of one booking stands (requirements §16.2). */
export function MoneyFacts({ money }: { money: CaseMoney }) {
  const owed = money.outstandingPaise < 0;
  const rows = [
    { label: money.cancelled ? "Cancellation charge" : "Agreed price", value: money.agreedPaise },
    ...(money.feesPaise > 0 ? [{ label: "of which food tasting", value: money.feesPaise }] : []),
    ...(money.priceReductionPaise > 0 && !money.cancelled ? [{ label: "Price reduction", value: -money.priceReductionPaise }] : []),
    { label: "Received", value: money.receivedPaise },
    ...(money.refundedPaise > 0 ? [{ label: "Paid back", value: money.refundedPaise }] : []),
    { label: owed ? "Owed to the customer" : "Still to pay", value: Math.abs(money.outstandingPaise), strong: true, bad: owed },
    { label: "Vendor cost", value: money.vendorCostPaise },
    ...(money.commissionsPayablePaise > 0 ? [{ label: "Commissions you pay", value: money.commissionsPayablePaise }] : []),
    ...(money.commissionsReceivablePaise > 0 ? [{ label: "Commissions you receive", value: money.commissionsReceivablePaise }] : []),
    { label: "Expenses of this event", value: money.expensesPaise },
  ];
  return (
    <div>
      <dl className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <div key={r.label} className={cn("flex justify-between gap-4", r.strong && "font-medium", r.bad && "text-danger")}>
            <dt>{r.label}</dt>
            <dd className="tabular-nums">{formatINR(r.value)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t-2 border-forest pt-2 font-medium text-forest">
          <dt>Left for you</dt>
          <dd className="tabular-nums">
            {formatINR(money.leftPaise)}
            {money.leftBp === null ? "" : ` (${formatBp(money.leftBp)})`}
          </dd>
        </div>
      </dl>
      {money.costsMissing ? <p className="mt-2 text-small text-charcoal-muted">Not final: some services have no vendor with an agreed cost yet.</p> : null}
    </div>
  );
}
