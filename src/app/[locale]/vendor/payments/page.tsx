import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { vendorPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import { getMyMoney } from "@/modules/vendorPayments/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("payment.vendor");
  return { title: t("title") };
}

/** VEN-10: a vendor's own work with what was agreed, paid and is still due. Nothing about the customer's price. */
export default async function VendorPaymentsPage() {
  const vendor = await vendorPage();
  const [money, t, common, current] = await Promise.all([getMyMoney(vendor), getTranslations("payment.vendor"), getTranslations("payment"), getLocale()]);
  const locale = current === "bn" ? "bn" : "en";
  const due = (paise: number) => ({ label: paise < 0 ? t("back") : t("due"), value: formatINR(Math.abs(paise)), strong: true, bad: paise < 0 });
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      {money.jobs.length === 0 ? (
        <EmptyState title={t("empty")} description={t("emptyBody")} />
      ) : (
        <>
          <Sums
            className="mb-10 max-w-xl"
            rows={[{ label: t("agreed"), value: formatINR(money.agreedPaise) }, { label: t("paid"), value: formatINR(money.paidPaise) }, due(money.duePaise)]}
          />
          <h2 className="mb-3 font-display text-h4 text-forest">{t("work")}</h2>
          <ul className="grid items-start gap-4 lg:grid-cols-2">
            {money.jobs.map((job) => (
              <li key={job.id} className="flex flex-col gap-3 rounded-panel border border-line bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div>
                    <h3 className="font-medium wrap-anywhere">{job.event[locale] || job.event.en}</h3>
                    {job.eventDate ? <p className="text-charcoal-muted">{formatDate(job.eventDate, locale, "long")}</p> : null}
                  </div>
                  {job.cancelled ? <StatusPill tone="neutral">{t("cancelled")}</StatusPill> : null}
                </div>
                <Sums rows={[{ label: t("agreed"), value: formatINR(job.agreedPaise) }, { label: t("paid"), value: formatINR(job.paidPaise) }, due(job.duePaise)]} />
                {job.payments.length > 0 ? (
                  <ul className="divide-y divide-line border-t border-line">
                    {job.payments.map((p) => (
                      <li key={p.id} className="flex items-start justify-between gap-4 py-2.5">
                        <div className="min-w-0">
                          <p>{p.type === "return" ? t("returned") : common(`kinds.${p.kind ?? "partial"}`)}</p>
                          <p className="text-small wrap-anywhere text-charcoal-muted">
                            {[formatDate(p.date, locale, "long"), common(`methods.${p.method}`), p.reference, p.number].filter(Boolean).join(", ")}
                          </p>
                        </div>
                        <span className="font-medium tabular-nums">
                          {p.type === "return" ? "−" : ""}
                          {formatINR(p.amountPaise)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-charcoal-muted">{t("none")}</p>
                )}
                <Link href={`/vendor/assignments/${job.id}`} prefetch={false} className="inline-flex min-h-11 items-center self-start text-forest underline underline-offset-4">
                  {t("open")}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Sums({ rows, className }: { rows: { label: string; value: string; strong?: boolean; bad?: boolean }[]; className?: string }) {
  return (
    <dl className={cn("flex flex-col gap-1", className)}>
      {rows.map((r) => (
        <div key={r.label} className={cn("flex justify-between gap-4", r.strong && "font-medium text-forest", r.bad && "text-danger")}>
          <dt>{r.label}</dt>
          <dd className="tabular-nums">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
