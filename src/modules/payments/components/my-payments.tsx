import { useLocale, useTranslations } from "next-intl";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { cn } from "@/lib/utils";
import { receiptPath } from "../paths";
import type { MyMoney, MyPayment } from "../queries";

/** Where the money of one booking stands, for its customer. */
export function MyMoneySummary({ money, cancelled }: { money: MyMoney; cancelled: boolean }) {
  const t = useTranslations("payment");
  const owed = money.duePaise < 0;
  const rows = [
    { label: cancelled ? t("charge") : t("agreed"), paise: money.toPayPaise + money.reductionPaise },
    ...(money.feesPaise > 0 ? [{ label: t("withTasting"), paise: money.feesPaise }] : []),
    ...(money.reductionPaise > 0 && !cancelled ? [{ label: t("reduction"), paise: -money.reductionPaise }] : []),
    { label: t("received"), paise: money.receivedPaise },
    ...(money.refundedPaise > 0 ? [{ label: t("refunded"), paise: money.refundedPaise }] : []),
  ];
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <dl className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between gap-4">
            <dt>{r.label}</dt>
            <dd className="tabular-nums">{formatINR(r.paise)}</dd>
          </div>
        ))}
        {money.duePaise === 0 ? null : (
          <div className="flex items-baseline justify-between gap-4 border-t-2 border-forest pt-2 font-medium text-forest">
            <dt>{owed ? t("owed") : t("due")}</dt>
            <dd className="font-display text-h3 tabular-nums">{formatINR(Math.abs(money.duePaise))}</dd>
          </div>
        )}
      </dl>
      {money.duePaise === 0 && money.receivedPaise > 0 && !cancelled ? <p className="font-medium text-success">{t("allPaid")}</p> : null}
      {money.waitingPaise > 0 ? <p className="rounded-crisp bg-warning-bg px-4 py-3">{t("waiting", { amount: formatINR(money.waitingPaise) })}</p> : null}
    </div>
  );
}

function stateOf(p: MyPayment): { key: "awaiting_verification" | "verified" | "rejected" | "sent" | "lower"; tone: StatusTone } {
  if (p.type === "refund") return p.status === "verified" ? { key: "sent", tone: "success" } : { key: "lower", tone: "info" };
  if (p.status === "verified") return { key: "verified", tone: "success" };
  return p.status === "rejected" ? { key: "rejected", tone: "danger" } : { key: "awaiting_verification", tone: "pending" };
}

/** Every payment and refund with its state; a receipt only for what the owner has confirmed (PAY-05). */
export function MyPaymentList({ payments }: { payments: MyPayment[] }) {
  const t = useTranslations("payment");
  const locale = useLocale() === "bn" ? "bn" : "en";
  if (payments.length === 0) return <p className="text-charcoal-muted">{t("list.empty")}</p>;
  return (
    <ul className="max-w-xl divide-y divide-line rounded-panel border border-line bg-white">
      {payments.map((p) => {
        const state = stateOf(p);
        // A price that became lower moved no money, so it has no day and no way of paying.
        const facts = state.key === "lower" ? [] : [formatDate(p.date, locale, "long"), t(`methods.${p.method}`), p.reference];
        return (
          <li key={p.id} className="flex flex-col gap-1.5 px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <p className="font-medium">{p.refundKind ? t(`refunds.${p.refundKind}`) : t(`kinds.${p.kind ?? "partial"}`)}</p>
              <p className={cn("font-medium tabular-nums", p.status === "rejected" && "text-charcoal-muted line-through")}>{formatINR(p.amountPaise)}</p>
            </div>
            {facts.length > 0 ? <p className="text-small wrap-anywhere text-charcoal-muted">{facts.filter(Boolean).join(", ")}</p> : null}
            {p.reason ? <p className="text-small whitespace-pre-line wrap-anywhere">{t("list.reason", { reason: p.reason })}</p> : null}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <StatusPill tone={state.tone}>{t(`status.${state.key}`)}</StatusPill>
              {p.receiptNumber && p.status === "verified" ? (
                <a
                  href={receiptPath(p.id)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={t("list.receiptNamed", { number: p.receiptNumber })}
                  className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4"
                >
                  {t("list.receipt")}
                </a>
              ) : null}
              {p.proof ? (
                <a href={p.proof} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
                  {t("list.proof")}
                </a>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
