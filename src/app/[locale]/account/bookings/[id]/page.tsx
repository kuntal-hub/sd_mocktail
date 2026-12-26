import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Timeline } from "@/components/ui/timeline";
import { formatDate, formatDateTime, formatTime } from "@/core/dates";
import { formatINR } from "@/core/money";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { AskToCancel } from "@/modules/bookings/components/ask-to-cancel";
import { ChangeForm } from "@/modules/bookings/components/change-form";
import { getMyBooking, listChanges } from "@/modules/bookings/queries";
import { MyRequestParts } from "@/modules/enquiries/components/my-request";
import { OpenEventButton } from "@/modules/family/components/open-event-button";
import { getMyMoney } from "@/modules/payments/queries";
import { getMyQuotation } from "@/modules/quotations/queries";
import { getReviewPage } from "@/modules/reviews/queries";
import { findTastingBookings } from "@/modules/tastings/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("booking");
  return { title: t("title") };
}

export default async function MyBookingPage({ params }: PageProps<"/[locale]/account/bookings/[id]">) {
  const customer = await customerPage();
  const { id } = await params;
  const booking = await getMyBooking(customer, id);
  if (!booking) notFound();
  const [review, r, offer, changes, money, pay, t, steps, current, tastings, tasting] = await Promise.all([
    getReviewPage(customer, id),
    getTranslations("reviews"),
    getMyQuotation(customer, id),
    listChanges(customer, id),
    getMyMoney(customer, id),
    getTranslations("payment"),
    getTranslations("booking"),
    getTranslations("workflow.timeline"),
    getLocale(),
    findTastingBookings(customer),
    getTranslations("tasting"),
  ]);
  const locale = current === "bn" ? "bn" : "en";
  const say = (text: { en: string; bn: string }) => text[locale] || text.en;
  const { cancellation, agreedPaise, advanceRequiredPaise } = booking;
  const waiting = offer?.canAnswer ?? false;
  const facts = [
    { label: t("date"), value: booking.eventDate ? formatDate(booking.eventDate, locale, "full") : t("noDate") },
    ...(booking.startTime && booking.endTime
      ? [{ label: t("time"), value: t("timeRange", { from: formatTime(booking.startTime, locale), to: formatTime(booking.endTime, locale) }) }]
      : []),
    ...(booking.place ? [{ label: t("place"), value: booking.place }] : []),
    ...(booking.guests ? [{ label: t("guests"), value: String(booking.guests) }] : []),
    ...(booking.services.length > 0 ? [{ label: t("services"), value: booking.services.map(say).join(", ") }] : []),
    { label: t("sent"), value: formatDate(new Date(booking.sentAt), locale, "long") },
  ];
  return (
    <>
      <Link href="/account/bookings" prefetch={false} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
        {t("back")}
      </Link>
      <PageHeader title={say(booking.event)} description={t("number", { number: booking.number })} />

      {review?.open || review?.review ? (
        <div className="mb-10 flex flex-col items-start gap-3">
          {review.review ? null : <p className="text-lead">{r("ask")}</p>}
          <Button asChild variant={review.review ? "secondary" : "primary"}>
            <Link href={`/account/bookings/${id}/review`}>{review.review ? r("read") : r("write")}</Link>
          </Button>
        </div>
      ) : null}

      <PanelSection title={t("price")}>
        <div className="flex flex-col items-start gap-4">
          {agreedPaise !== null ? (
            <dl className="grid w-full grid-cols-2 gap-4 sm:max-w-md">
              <div>
                <dt className="text-charcoal-muted">{t("agreed")}</dt>
                <dd className="font-display text-h3 text-forest tabular-nums">{formatINR(agreedPaise)}</dd>
              </div>
              {booking.receivedPaise > 0 ? (
                <div>
                  <dt className="text-charcoal-muted">{t("paid")}</dt>
                  <dd className="font-display text-h3 text-forest tabular-nums">{formatINR(booking.receivedPaise)}</dd>
                </div>
              ) : advanceRequiredPaise && cancellation?.status !== "approved" ? (
                <div>
                  <dt className="text-charcoal-muted">{t("advance")}</dt>
                  <dd className="font-display text-h3 text-forest tabular-nums">{formatINR(advanceRequiredPaise)}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
          {booking.step === "advance_due" && advanceRequiredPaise && cancellation?.status !== "requested" ? <p>{t("payAdvance", { amount: formatINR(advanceRequiredPaise) })}</p> : null}
          {money && money.duePaise < 0 ? <p className="font-medium">{`${pay("owed")}: ${formatINR(-money.duePaise)}`}</p> : null}
          {booking.step === "refunded" ? <p className="font-medium text-success">{pay("refundDone")}</p> : null}
          {money ? (
            <Button asChild variant={money.duePaise > 0 && !waiting && cancellation?.status !== "approved" ? "primary" : "secondary"}>
              <Link href={`/account/bookings/${id}/payments`}>{money.duePaise > 0 && cancellation?.status !== "approved" ? pay("payNow") : pay("open")}</Link>
            </Button>
          ) : null}
          {waiting ? <p className="font-medium">{agreedPaise === null ? t("waiting") : t("waitingChange")}</p> : null}
          {offer ? (
            <Button asChild variant={waiting ? "primary" : "secondary"}>
              <Link href={`/account/bookings/${id}/quotation`}>{waiting ? t("answerQuotation") : t("readQuotation")}</Link>
            </Button>
          ) : (
            <p>{t("noQuotation")}</p>
          )}
        </div>
      </PanelSection>

      <PanelSection title={t("timeline")}>
        <Timeline
          entries={booking.timeline.map((e) => ({
            id: e.step,
            title: steps(e.step),
            state: e.state,
            time: e.at ? formatDateTime(new Date(e.at), locale) : undefined,
          }))}
        />
      </PanelSection>

      {booking.progress.length > 0 || booking.eventDay ? (
        <PanelSection title={t("progress")}>
          {booking.eventDay ? (
            <Button asChild className="mb-6">
              <Link href={`/account/bookings/${id}/tracker`}>{t("day.open")}</Link>
            </Button>
          ) : null}
          <Timeline entries={booking.progress.map((p) => ({ id: p.step, title: t(`steps.${p.step as "vendor_arrived"}`), state: "done" as const, time: formatDateTime(new Date(p.at), locale) }))} />
        </PanelSection>
      ) : null}

      <PanelSection title={t("event")}>
        <dl className="flex flex-col gap-3">
          {facts.map((f) => (
            <div key={f.label} className="grid gap-x-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-charcoal-muted">{f.label}</dt>
              <dd className="wrap-anywhere">{f.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6">
          <OpenEventButton bookingId={id} />
        </div>
        {tastings.some((b) => b.id === id) ? (
          <Link href={`/account/tastings?booking=${id}`} prefetch={false} className="mt-3 inline-flex min-h-11 items-center text-forest underline underline-offset-4">
            {tasting("open")}
          </Link>
        ) : null}
      </PanelSection>

      <MyRequestParts customer={customer} bookingId={id} number={booking.number} locale={locale} />

      {booking.canAskForChange || changes.length > 0 ? (
        <PanelSection title={booking.canAskForChange ? t("changes.title") : t("changes.asked")} description={booking.canAskForChange ? t("changes.lead") : undefined}>
          <div className="flex flex-col gap-6">
            {changes.length > 0 ? (
              <ul className="divide-y divide-line border-y border-line" aria-label={t("changes.asked")}>
                {changes.map((c) => (
                  <li key={c.id} className="py-3">
                    <p className="font-medium">
                      {t(`changes.kinds.${c.kind}`)}
                      {c.guests ? `: ${c.guests}` : ""}
                    </p>
                    <p className="whitespace-pre-line wrap-anywhere">{c.note}</p>
                    <p className="text-small text-charcoal-muted">
                      {`${formatDate(new Date(c.at), locale, "long")}, ${t(`changes.statuses.${c.status}`)}`}
                    </p>
                    {c.answer ? <p className="whitespace-pre-line wrap-anywhere">{t("changes.answer", { text: c.answer })}</p> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {booking.canAskForChange ? <ChangeForm bookingId={id} key={changes.length} /> : null}
          </div>
        </PanelSection>
      ) : null}

      {cancellation || booking.canAskToCancel ? (
        <PanelSection title={booking.canAskToCancel ? t("cancel.title") : t("cancel.heading")} description={booking.canAskToCancel ? t("cancel.lead") : undefined}>
          <div className="flex flex-col items-start gap-4">
            {cancellation ? (
              <div>
                <p className="font-medium">{t(`cancel.${cancellation.status}`)}</p>
                {cancellation.status === "approved" ? (
                  <p>{cancellation.chargePaise ? t("cancel.charge", { amount: formatINR(cancellation.chargePaise) }) : t("cancel.noCharge")}</p>
                ) : null}
                {cancellation.note ? <p className="whitespace-pre-line wrap-anywhere">{cancellation.note}</p> : null}
              </div>
            ) : null}
            {booking.canAskToCancel ? <AskToCancel bookingId={id} /> : null}
            <Link href="/cancellation-refund" className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
              {t("cancel.terms")}
            </Link>
          </div>
        </PanelSection>
      ) : null}
    </>
  );
}
