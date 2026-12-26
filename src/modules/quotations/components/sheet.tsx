import { type BrandLogo, BrandMark } from "@/components/brand/logo/brand-mark";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatTime } from "@/core/dates";
import { formatINR } from "@/core/money";
import type { LineChange } from "@/core/pricing";
import type { Translate } from "@/lib/i18n/translator";
import { cn } from "@/lib/utils";
import type { Text2 } from "@/modules/catalog/dto";
import type { DocumentLine, LineGroup } from "../document";
import type { CustomerQuotation } from "../queries";

export type LineMarks = ReadonlyMap<string, { change: Exclude<LineChange, "same" | "removed">; beforePaise: number | null }>;

const GROUPS: readonly LineGroup[] = ["package", "food", "serving", "catering", "decoration", "photography", "other", "addon", "transport"];

/**
 * The quotation as the customer reads it: on their page, behind a shared link and on paper, so all
 * three always say the same. It can show only what is in the document that was sent. `t` reads the
 * "quotation" texts and `pricing` the "pricing" texts, both in `locale`.
 */
export function QuotationSheet({
  quotation,
  locale,
  t,
  pricing,
  logo,
  marks,
  className,
}: {
  quotation: CustomerQuotation;
  locale: "en" | "bn";
  t: Translate;
  pricing: Translate;
  logo: BrandLogo;
  /** what is different from the quotation before it */
  marks?: LineMarks;
  className?: string;
}) {
  const { document: d } = quotation;
  const say = (text: Text2) => text[locale] || text.en;
  const day = (value: string) => formatDate(value, locale, "long");
  const { event, totals } = d;
  const groups = GROUPS.flatMap((key) => {
    const lines = d.lines.filter((l) => l.group === key);
    return lines.length > 0 ? [{ key, lines }] : [];
  });
  const included = [...(d.packageServices ?? []).map(say), ...d.included.map((key) => pricing(`components.${key}`))];
  const after = d.lines.filter((l) => ["discount", "tax", "rounding"].includes(l.group));
  const facts = [
    { label: t("event"), value: say(event.name) },
    { label: t("date"), value: event.date ? formatDate(event.date, locale, "full") : t("notFixed") },
    ...(event.startTime && event.endTime
      ? [{ label: t("time"), value: t("timeRange", { from: formatTime(event.startTime, locale), to: formatTime(event.endTime, locale) }) }]
      : []),
    ...(event.place ? [{ label: t("place"), value: event.place }] : []),
    { label: t("guests"), value: String(event.guests) },
  ];
  return (
    <article lang={locale} className={cn("quotation-sheet flex flex-col gap-8 bg-white text-charcoal", className)}>
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
        <div className="flex min-w-0 items-start gap-3">
          <BrandMark logo={logo} surface="light" size={52} className="shrink-0" />
          <div className="min-w-0">
            <p className="font-display text-h4 text-forest">{say(d.business.name)}</p>
            <p className="text-small text-charcoal-muted wrap-anywhere">
              {[d.business.phone, d.business.email].filter(Boolean).join(", ")}
              {say(d.business.address) ? <span className="block whitespace-pre-line">{say(d.business.address)}</span> : null}
            </p>
          </div>
        </div>
        <div className="sm:text-right">
          <h2 className="font-display text-h2 text-forest">{t("title")}</h2>
          <p className="tabular-nums">{quotation.number}</p>
        </div>
      </header>

      <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
        <dl className="flex flex-col gap-2">
          <Fact label={t("preparedFor")} value={d.customer.name} />
          <Fact label={t("sent")} value={formatDate(new Date(quotation.sentAt), locale, "long")} />
          <Fact label={t("validUntil")} value={day(quotation.validUntil)} />
        </dl>
        <dl className="flex flex-col gap-2">
          {facts.map((f) => (
            <Fact key={f.label} {...f} />
          ))}
        </dl>
      </div>

      {d.message ? <p className="max-w-measure text-lead whitespace-pre-line">{d.message}</p> : null}

      {d.menu.length > 0 ? (
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6">
            <h3 className="font-display text-h3 text-forest">{t("menu")}</h3>
            {d.catering ? (
              <p className="text-charcoal-muted">
                {[
                  pricing(`cateringTypes.${d.catering.type}`),
                  t("menuCount", { count: d.catering.itemCount }),
                  ...(d.catering.perPlatePaise === null ? [] : [t("perPlate", { price: formatINR(d.catering.perPlatePaise) })]),
                ].join(", ")}
              </p>
            ) : null}
          </div>
          <ul className="mt-3 columns-1 gap-x-8 sm:columns-2 print:columns-3">
            {d.menu.map((slot, i) => (
              <li key={i} className="break-inside-avoid py-1 font-display">
                {slot.length > 1 ? t("together", { first: say(slot[0]!), rest: slot.slice(1).map(say).join(", ") }) : say(slot[0]!)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {included.length > 0 ? (
        <section>
          <h3 className="font-medium">{t(d.lines.some((l) => l.group === "package") ? "includedPackage" : "included")}</h3>
          <p>{included.join(", ")}</p>
        </section>
      ) : null}

      <section>
        <h3 className="font-display text-h3 text-forest">{t("prices")}</h3>
        <table className="mt-3 w-full border-collapse text-left">
          <thead className="sr-only">
            <tr>
              <th scope="col">{t("item")}</th>
              <th scope="col">{t("amount")}</th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.key} className="break-inside-avoid">
              {groups.length > 1 ? (
                <tr>
                  <th scope="rowgroup" colSpan={2} className="pt-4 pb-1 font-medium text-gold-ink">
                    {t(`groups.${group.key}`)}
                  </th>
                </tr>
              ) : null}
              {group.lines.map((line) => (
                <Row key={line.id} line={line} label={say(line.label)} t={t} mark={marks?.get(line.id)} />
              ))}
            </tbody>
          ))}
          {after.length > 0 ? (
            <tbody className="break-inside-avoid border-t border-line-strong">
              {after.map((line) => (
                <Row key={line.id} line={line} label={say(line.label)} t={t} mark={marks?.get(line.id)} />
              ))}
            </tbody>
          ) : null}
        </table>
      </section>

      <Pour t={t} totals={totals} advancePaise={d.advancePaise} duePaise={d.duePaise} />
      {d.taxIncluded ? <p className="-mt-5 text-small text-charcoal-muted">{t("taxIncluded", { tax: say(d.taxIncluded), amount: formatINR(totals.taxPaise) })}</p> : null}

      {say(d.terms) ? (
        <section>
          <h3 className="font-medium">{t("terms")}</h3>
          <p className="mt-1 max-w-measure text-small whitespace-pre-line">{say(d.terms)}</p>
        </section>
      ) : null}
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
      <dt className="text-charcoal-muted">{label}</dt>
      <dd className="font-medium wrap-anywhere">{value}</dd>
    </div>
  );
}

function Row({ line, label, t, mark }: { line: DocumentLine; label: string; t: Translate; mark?: { change: "added" | "changed"; beforePaise: number | null } }) {
  return (
    <tr className={cn("border-b border-line align-top", mark && "bg-warning-bg")}>
      <th scope="row" className={cn("py-2.5 pr-4 font-normal", mark && "pl-2")}>
        <span className="wrap-anywhere">{label}</span> {mark ? <Badge variant="gold">{t(`mark.${mark.change}`)}</Badge> : null}
        {line.qty !== null && line.unitPaise !== null ? (
          <span className="block text-small text-charcoal-muted tabular-nums">{t("quantity", { count: line.qty, price: formatINR(line.unitPaise) })}</span>
        ) : null}
      </th>
      <td className={cn("py-2.5 text-right tabular-nums", mark && "pr-2")}>
        {formatINR(line.amountPaise)}
        {mark?.change === "changed" && mark.beforePaise !== null ? (
          <span className="block text-small text-charcoal-muted">{t("was", { price: formatINR(mark.beforePaise) })}</span>
        ) : null}
      </td>
    </tr>
  );
}

/**
 * The total as one filled glass: the forest part is the advance, in its true proportion. The one
 * strong element of the page, because this is the number the customer decides about.
 */
function Pour({ t, totals, advancePaise, duePaise }: { t: Translate; totals: CustomerQuotation["document"]["totals"]; advancePaise: number; duePaise: number }) {
  const share = totals.totalPaise > 0 ? (advancePaise / totals.totalPaise) * 100 : 0;
  return (
    <section className="break-inside-avoid">
      {totals.discountPaise > 0 ? (
        <p className="flex justify-between gap-4 text-charcoal-muted tabular-nums">
          <span>{t("beforeDiscount")}</span>
          <span>{formatINR(totals.grossPaise)}</span>
        </p>
      ) : null}
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 font-display text-forest">
        <span className="text-h3">{t("total")}</span>
        <span className="text-h2 tabular-nums">{formatINR(totals.totalPaise)}</span>
      </p>
      {advancePaise > 0 ? (
        <>
          <div
            role="img"
            aria-label={t("split", { advance: formatINR(advancePaise), rest: formatINR(duePaise) })}
            className="print-colors mt-3 h-4 overflow-hidden rounded-pill border border-forest bg-white"
          >
            <div className="h-full bg-forest" style={{ width: `${share}%` }} />
          </div>
          <dl className="mt-2 flex flex-wrap justify-between gap-x-6 gap-y-2">
            <div>
              <dt className="text-small text-charcoal-muted">{t("advance")}</dt>
              <dd className="font-semibold tabular-nums">{formatINR(advancePaise)}</dd>
            </div>
            <div className="sm:text-right">
              <dt className="text-small text-charcoal-muted">{t("rest")}</dt>
              <dd className="font-semibold tabular-nums">{formatINR(duePaise)}</dd>
            </div>
          </dl>
        </>
      ) : null}
    </section>
  );
}
