import { TriangleAlertIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ISSUE_TEXT } from "@/components/admin/pricing/issue-text";
import { PriceBreakdown } from "@/components/ui/price/price-breakdown";
import { formatINR } from "@/core/money";
import { lineLabel, toPriceView } from "@/modules/pricing/view";
import type { PackageRecord } from "../../admin-queries";

/** What the saved package costs a customer, what it would cost bought separately, and what it costs the business (PKG-07). */
export async function PriceCheck({ check, specialRateWaits }: Pick<PackageRecord, "check" | "specialRateWaits">) {
  const t = await getTranslations({ locale: "en", namespace: "pricing" });
  const { customer, separately, costPaise, costComplete, belowCost } = check;
  const amount = (r: typeof separately) =>
    r.totalPaise === null ? "Not all prices are set" : `${formatINR(r.totalPaise)}${r.status === "PARTIAL" ? " and parts without a price" : ""}`;
  return (
    <div className="flex max-w-xl flex-col gap-5">
      {belowCost ? (
        <div role="alert" className="flex gap-3 rounded-crisp border-l-4 border-danger bg-danger-bg px-4 py-3">
          <TriangleAlertIcon className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
          <div>
            <p className="font-medium">The price is below your cost.</p>
            <p>
              Your known costs for this package are {formatINR(costPaise)}. Raise the base price, or take something out of the package.
            </p>
          </div>
        </div>
      ) : null}
      {customer.issues.length > 0 ? (
        <ul className="rounded-crisp border-l-4 border-warning bg-warning-bg px-4 py-3">
          {customer.issues.map((issue, i) => (
            <li key={i}>{ISSUE_TEXT[issue.code]}</li>
          ))}
        </ul>
      ) : null}
      {specialRateWaits ? (
        <p className="rounded-crisp border-l-4 border-warning bg-warning-bg px-4 py-3">
          The special rate has no effect yet: enter the normal plate rate for this menu size and number of guests under Catering Pricing
          Manager, then save this package again.
        </p>
      ) : null}
      <PriceBreakdown
        lines={customer.lines.map((line) => ({ id: line.id, label: lineLabel(line, "en", t), amount: line.amountPaise }))}
        total={toPriceView(customer, (line) => lineLabel(line, "en", t))}
      />
      <dl className="flex flex-col gap-2">
        <div className="flex flex-wrap justify-between gap-x-6">
          <dt className="text-charcoal-muted">The same dishes and services at your normal rates</dt>
          <dd className="font-medium tabular-nums">{amount(separately)}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-6">
          <dt className="text-charcoal-muted">What it costs you. Only you see this.</dt>
          <dd className="font-medium tabular-nums">
            {costPaise === 0 && !costComplete ? "No costs entered" : `${costComplete ? "" : "At least "}${formatINR(costPaise)}`}
          </dd>
        </div>
      </dl>
    </div>
  );
}
