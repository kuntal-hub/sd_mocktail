import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { customerPage } from "@/lib/auth/page-guards";
import { Link } from "@/lib/i18n/navigation";
import { ReviewForm } from "@/modules/reviews/components/review-form";
import { getReviewPage } from "@/modules/reviews/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reviews");
  return { title: t("title") };
}

/** Once for each completed booking (REV-01): the form, or afterwards what they wrote and what became of it. */
export default async function ReviewPage({ params }: PageProps<"/[locale]/account/bookings/[id]/review">) {
  const customer = await customerPage();
  const { id } = await params;
  const page = await getReviewPage(customer, id);
  if (!page) notFound();
  const [t, current] = await Promise.all([getTranslations("reviews"), getLocale()]);
  const locale = current === "bn" ? "bn" : "en";
  const say = (text: { en: string; bn: string }) => text[locale] || text.en;
  const { review } = page;
  return (
    <>
      <Link href={`/account/bookings/${id}`} prefetch={false} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
        {t("back")}
      </Link>
      <PageHeader title={review ? t("yours") : t("title")} description={say(page.event)} />
      {review ? (
        <div className="flex max-w-measure flex-col items-start gap-4">
          <StatusPill tone={review.status === "approved" ? "success" : review.status === "pending" ? "pending" : "neutral"}>{t(`status.${review.status}`)}</StatusPill>
          <p className="font-medium text-forest">{t("outOf", { rating: review.overall })}</p>
          <blockquote lang={review.locale} className="text-lead whitespace-pre-line wrap-anywhere text-forest">
            {review.text}
          </blockquote>
          {review.services.length > 0 ? (
            <dl className="flex w-full flex-col gap-2">
              {review.services.map((s) => (
                <div key={s.categoryId} className="grid gap-x-4 sm:grid-cols-[14rem_1fr]">
                  <dt className="text-charcoal-muted">{say(s.name)}</dt>
                  <dd>{t("outOf", { rating: s.rating })}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {review.photos.length > 0 ? (
            <ul className="grid w-full grid-cols-2 gap-4 sm:grid-cols-4">
              {review.photos.map((src, i) => (
                <li key={src}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- private until approved, from our own address */}
                  <img src={src} alt={t("photoNumber", { number: i + 1 })} className="aspect-square w-full rounded-crisp bg-ivory-deep object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
          {review.reply ? (
            <div className="border-l-2 border-gold pl-4">
              <p className="text-small font-medium">{t("reply")}</p>
              <p className="whitespace-pre-line wrap-anywhere">{review.reply}</p>
            </div>
          ) : null}
        </div>
      ) : page.open ? (
        <ReviewForm bookingId={id} name={page.name} services={page.services} />
      ) : (
        <EmptyState title={t("notYetTitle")} description={t("notYetBody")} />
      )}
    </>
  );
}
