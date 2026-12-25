import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, formatTime, toLocalDate } from "@/core/dates";
import { formatINR } from "@/core/money";
import { vendorPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { QuoteHistory } from "@/modules/assignments/components/quote-history";
import { UpdateList } from "@/modules/assignments/components/update-list";
import { AnswerRequest, NextWorkStep, ReportProgress, SendPrice } from "@/modules/assignments/components/vendor-work";
import { WorkStatus } from "@/modules/assignments/components/work-status";
import { getMyWork } from "@/modules/assignments/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("assignment");
  return { title: t("one") };
}

export default async function VendorAssignmentPage({ params }: PageProps<"/[locale]/vendor/assignments/[id]">) {
  const vendor = await vendorPage();
  const work = await getMyWork(vendor, (await params).id);
  if (!work) notFound();
  const [t, statuses, services, current] = await Promise.all([
    getTranslations("assignment"),
    getTranslations("workflow.assignment"),
    getTranslations("auth.services"),
    getLocale(),
  ]);
  const locale = current === "bn" ? "bn" : "en";
  const facts = [
    { label: t("facts.services"), value: work.serviceKeys.map((k) => services(k)).join(", ") },
    ...(work.startTime && work.endTime ? [{ label: t("facts.time"), value: t("facts.range", { from: formatTime(work.startTime, locale), to: formatTime(work.endTime, locale) }) }] : []),
    ...(work.place ? [{ label: t("facts.place"), value: work.place }] : []),
    ...(work.guests ? [{ label: t("facts.guests"), value: String(work.guests) }] : []),
    ...(work.customer ? [{ label: t("facts.customer"), value: work.customer }] : []),
  ];
  const revise = work.status === "quote_submitted" && work.quotes[0]?.status === "revision_requested" ? work.quotes[0] : null;
  return (
    <>
      <Link href="/vendor/assignments" prefetch={false} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
        {t("back")}
      </Link>
      <PageHeader
        title={work.eventDate ? formatDate(work.eventDate, locale, "full") : work.event[locale] || work.event.en}
        description={work.eventDate ? work.event[locale] || work.event.en : t("noDate")}
      />
      <div className="mb-8 flex flex-col items-start gap-4">
        <WorkStatus status={work.status}>{statuses(work.status)}</WorkStatus>
        {work.canAnswer ? <AnswerRequest work={work} /> : null}
        {revise ? <p className="max-w-measure wrap-anywhere">{t("askedAgain", { text: revise.answer ?? "" })}</p> : null}
        {work.agreedCostPaise !== null ? <p>{t("agreed", { amount: formatINR(work.agreedCostPaise) })}</p> : null}
        {work.status === "quote_approved" ? <p>{t("waitForBooking")}</p> : null}
        {work.rejectReason ? <p className="wrap-anywhere">{t("youSaid", { text: work.rejectReason })}</p> : null}
        {work.cancelReason ? <p className="wrap-anywhere">{t("cancelled", { text: work.cancelReason })}</p> : null}
        <NextWorkStep work={work} />
      </div>

      <PanelSection title={t("facts.title")}>
        <dl className="flex flex-col gap-3">
          {facts.map((f) => (
            <div key={f.label} className="grid gap-x-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-charcoal-muted">{f.label}</dt>
              <dd className="wrap-anywhere">{f.value}</dd>
            </div>
          ))}
          {work.customerPhone ? (
            <div className="grid gap-x-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-charcoal-muted">{t("facts.phone")}</dt>
              <dd>
                <a href={`tel:+91${work.customerPhone.replace(/\s/g, "")}`} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4 tabular-nums">
                  {work.customerPhone}
                </a>
              </dd>
            </div>
          ) : null}
        </dl>
        {work.message ? <p className="mt-5 rounded-panel bg-ivory-deep p-4 whitespace-pre-line wrap-anywhere">{work.message}</p> : null}
      </PanelSection>

      {work.menu.length > 0 ? (
        <PanelSection title={t("menu")} description={t("menuLead")}>
          <ol className="columns-1 gap-8 sm:columns-2">
            {work.menu.map((dishes, i) => (
              <li key={i} className="break-inside-avoid py-1">
                {dishes.map((d) => d[locale] || d.en).join(` ${t("or")} `)}
              </li>
            ))}
          </ol>
        </PanelSection>
      ) : null}

      {work.canQuote || work.quotes.length > 0 ? (
        <PanelSection title={t("price.title")} description={work.canQuote ? t("price.lead") : undefined}>
          <div className="flex flex-col gap-6">
            {work.quotes.length > 0 ? <QuoteHistory quotes={work.quotes} /> : null}
            {work.canQuote ? <SendPrice key={work.version} work={work} today={toLocalDate()} /> : null}
          </div>
        </PanelSection>
      ) : null}

      {work.canReport || work.updates.length > 0 ? (
        <PanelSection title={t("report.title")} description={work.canReport ? t("report.lead") : undefined}>
          <div className="flex flex-col gap-8">
            {work.updates.length > 0 ? <UpdateList updates={work.updates} /> : null}
            {work.canReport ? <ReportProgress work={work} /> : null}
          </div>
        </PanelSection>
      ) : null}
    </>
  );
}
