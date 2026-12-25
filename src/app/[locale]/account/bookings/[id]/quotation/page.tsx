import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { formatDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { getTranslator } from "@/lib/i18n/translator";
import { getBrand } from "@/modules/business/queries";
import { AnswerPanel } from "@/modules/quotations/components/answer-panel";
import { Differences } from "@/modules/quotations/components/differences";
import { MarkViewed } from "@/modules/quotations/components/mark-viewed";
import { type LineMarks, QuotationSheet } from "@/modules/quotations/components/sheet";
import { QuotationShare } from "@/modules/quotations/components/quotation-share";
import { type CustomerQuotation, getMyQuotation, listMyQuotationLinks } from "@/modules/quotations/queries";
import { quotationPrintPath } from "@/modules/quotations/paths";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("quotation");
  return { title: t("title") };
}

const TONES: Record<CustomerQuotation["status"], StatusTone> = {
  sent: "pending",
  accepted: "success",
  rejected: "neutral",
  changes_requested: "info",
  expired: "danger",
  superseded: "neutral",
};

export default async function MyQuotationPage({ params, searchParams }: PageProps<"/[locale]/account/bookings/[id]/quotation">) {
  const customer = await customerPage();
  const [{ id }, { v }] = await Promise.all([params, searchParams]);
  const offer = await getMyQuotation(customer, id, typeof v === "string" ? v : undefined);
  if (!offer) notFound();
  const locale = (await getLocale()) === "bn" ? "bn" : "en";
  const [t, pricing, brand, links] = await Promise.all([
    getTranslator(locale, "quotation"),
    getTranslator(locale, "pricing"),
    getBrand(customer),
    listMyQuotationLinks(customer, offer.quotation.id),
  ]);
  const { quotation, history } = offer;
  const { document } = quotation;
  const newest = history[0]!;
  const here = `/account/bookings/${id}/quotation`;
  const marks: LineMarks = new Map(
    offer.changes.flatMap((c) => (c.change === "removed" ? [] : [[c.id, { change: c.change, beforePaise: c.beforePaise }] as const])),
  );
  return (
    <>
      <MarkViewed revisionId={quotation.id} />
      <Link href={`/account/bookings/${id}`} prefetch={false} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
        {t("back")}
      </Link>
      <div className="mt-2 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-h2 text-forest tabular-nums">{quotation.number}</h1>
          <StatusPill tone={TONES[quotation.status]}>{t(`statuses.${quotation.status}`)}</StatusPill>
        </div>
        <Button asChild variant="secondary" size="sm">
          <a href={quotationPrintPath(quotation.id)} target="_blank" rel="noreferrer">
            {t("print")}
          </a>
        </Button>
      </div>
      {newest.id !== quotation.id ? (
        <p className="mb-6 rounded-crisp bg-warning-bg px-4 py-3">
          {t("older", { number: newest.number })}{" "}
          <Link href={here} className="font-medium text-forest underline underline-offset-4">
            {t("openNewest")}
          </Link>
        </p>
      ) : null}
      {quotation.kind === "change_order" && offer.canAnswer ? <p className="mb-6 max-w-measure text-lead">{t("changeOrder")}</p> : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          {offer.previousNumber ? <Differences offer={offer} locale={locale} t={t} /> : null}
          <QuotationSheet
            quotation={quotation}
            locale={locale}
            t={t}
            pricing={pricing}
            logo={brand.logo}
            marks={marks}
            className="rounded-panel border border-line p-5 sm:p-8"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-8 lg:sticky lg:top-6">
          {offer.canAnswer ? (
            <AnswerPanel
              revisionId={quotation.id}
              number={quotation.number}
              expired={quotation.status === "expired"}
              isChange={quotation.kind === "change_order"}
              total={formatINR(document.totals.totalPaise)}
              advance={formatINR(document.advancePaise)}
              until={formatDate(quotation.validUntil, locale, "long")}
            />
          ) : offer.renewalAsked ? (
            <p role="status" className="rounded-panel bg-ivory-deep p-5 font-medium">
              {t("answer.renewed")}
            </p>
          ) : null}
          {history.length > 1 ? (
            <section>
              <h2 className="font-display text-h4 text-forest">{t("history")}</h2>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {history.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-x-3 py-1.5">
                    {h.id === quotation.id ? (
                      <span className="inline-flex min-h-11 items-center font-medium tabular-nums">{h.number}</span>
                    ) : (
                      <Link href={`${here}?v=${h.id}`} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4 tabular-nums">
                        {h.number}
                      </Link>
                    )}
                    <span className="tabular-nums">{formatINR(h.totalPaise)}</span>
                    <span className="w-full text-small text-charcoal-muted">{t(`statuses.${h.status}`)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section>
            <h2 className="font-display text-h4 text-forest">{t("share")}</h2>
            <p className="mb-4 text-charcoal-muted">{t("shareHelp")}</p>
            <QuotationShare revisionId={quotation.id} number={quotation.number} business={document.business.name[locale] || document.business.name.en} links={links} />
          </section>
        </div>
      </div>
    </>
  );
}
