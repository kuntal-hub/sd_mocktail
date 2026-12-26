import { type BrandLogo, BrandMark } from "@/components/brand/logo/brand-mark";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import type { Translate } from "@/lib/i18n/translator";
import type { Receipt } from "../queries";

/** A receipt on paper (PAY-05), in the customer's language. `t` reads the "payment" texts in `locale`. */
export function ReceiptSheet({ receipt, locale, t, logo }: { receipt: Receipt; locale: "en" | "bn"; t: Translate; logo: BrandLogo }) {
  const say = (text: { en: string; bn: string }) => text[locale] || text.en;
  const { business } = receipt;
  const facts = [
    { label: t("receipt.number"), value: receipt.number },
    { label: t("receipt.date"), value: formatDate(receipt.date, locale, "long") },
    { label: t("receipt.from"), value: receipt.customer },
    ...(receipt.kind ? [{ label: t("receipt.for"), value: t(`kinds.${receipt.kind}`) }] : []),
    { label: t("receipt.booking"), value: receipt.bookingNumber },
    { label: t("receipt.event"), value: [say(receipt.event), receipt.eventDate ? formatDate(receipt.eventDate, locale, "long") : null].filter(Boolean).join(", ") },
    { label: t("receipt.method"), value: t(`methods.${receipt.method}`) },
    ...(receipt.reference ? [{ label: t("receipt.reference"), value: receipt.reference }] : []),
  ];
  return (
    <article lang={locale} className="quotation-sheet flex flex-col gap-8 bg-white p-6 text-charcoal shadow-float sm:p-12">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
        <div className="flex min-w-0 items-start gap-3">
          <BrandMark logo={logo} surface="light" size={52} className="shrink-0" />
          <div className="min-w-0">
            <p className="font-display text-h4 text-forest">{say(business.name)}</p>
            <p className="text-small wrap-anywhere text-charcoal-muted">
              {[business.phone, business.email].filter(Boolean).join(", ")}
              {say(business.address) ? <span className="block whitespace-pre-line">{say(business.address)}</span> : null}
            </p>
          </div>
        </div>
        <h2 className="font-display text-h2 text-forest">{t("receipt.title")}</h2>
      </header>
      <dl className="divide-y divide-line border-y border-line">
        {facts.map((f) => (
          <div key={f.label} className="grid gap-x-6 py-2.5 sm:grid-cols-[14rem_1fr] print:grid-cols-[14rem_1fr]">
            <dt className="text-charcoal-muted">{f.label}</dt>
            <dd className="wrap-anywhere">{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className="flex flex-wrap items-baseline justify-between gap-4 border-b-2 border-forest pb-3 font-medium text-forest">
        <span>{t("receipt.amount")}</span>
        <span className="font-display text-h2 tabular-nums">{formatINR(receipt.amountPaise)}</span>
      </p>
      <footer className="text-small text-charcoal-muted">
        {receipt.taxOn ? <p className="font-medium text-charcoal">{t("receipt.notTax")}</p> : null}
        <p>{t("receipt.made")}</p>
      </footer>
    </article>
  );
}
