import { useTranslations } from "next-intl";
import { formatDate } from "@/core/dates";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import type { PublicReview } from "@/modules/reviews/queries";

/** A person's words, in the language they were said, with who, when and how we got them (REV-03, REV-04). */
export function ReviewQuote({ review, locale, large = false }: { review: PublicReview; locale: Locale; large?: boolean }) {
  const t = useTranslations("site.reviews");
  return (
    <figure>
      {review.rating ? <p className="mb-2 font-medium text-forest">{t("stars", { rating: review.rating })}</p> : null}
      <blockquote lang={review.locale} className={cn("whitespace-pre-line text-forest", large ? "font-display text-h3" : "text-lead")}>
        <p>{review.text}</p>
      </blockquote>
      {review.photos.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-3">
          {review.photos.map((src, i) => (
            <li key={src}>
              {/* eslint-disable-next-line @next/next/no-img-element -- through /api/photos, so it disappears when the review is hidden */}
              <img src={src} alt={t("photo", { number: i + 1, name: review.name })} loading="lazy" className="size-28 rounded-crisp bg-ivory-deep object-cover" />
            </li>
          ))}
        </ul>
      ) : null}
      <figcaption className="mt-3">
        <span className="font-medium">{review.name}</span>
        <span className="mt-0.5 block text-small text-charcoal-muted">
          {[review.eventType?.[locale], review.date ? formatDate(review.date, locale, "long") : null].filter(Boolean).join(", ")}
        </span>
        <span className="block text-small text-charcoal-muted">{review.external ? t("external") : t("verified")}</span>
      </figcaption>
      {review.reply ? (
        <div className="mt-4 border-l-2 border-gold pl-4">
          <p className="text-small font-medium">{t("reply")}</p>
          <p className="whitespace-pre-line">{review.reply}</p>
        </div>
      ) : null}
    </figure>
  );
}
