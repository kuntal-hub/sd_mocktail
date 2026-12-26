import { ChevronRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { formatDate } from "@/core/dates";
import type { CustomerStep } from "@/core/workflow";
import { Link } from "@/lib/i18n/navigation";
import type { MyBookingRow } from "../queries";

const TONES: Partial<Record<CustomerStep, StatusTone>> = {
  quotation_ready: "warning",
  advance_due: "warning",
  confirmed: "success",
  preparation: "success",
  event_day: "success",
  completed: "neutral",
  cancelled: "danger",
  refund_pending: "info",
  refunded: "neutral",
};

/** The customer's bookings, each one a link. Yellow means: something is waiting for them. */
export async function BookingList({ items, locale }: { items: MyBookingRow[]; locale: "en" | "bn" }) {
  const [t, steps] = await Promise.all([getTranslations("booking"), getTranslations("workflow.timeline")]);
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((b) => (
        <li key={b.id}>
          <Link href={`/account/bookings/${b.id}`} className="group flex items-center gap-4 py-4">
            <span className="min-w-0 flex-1">
              <span className="block font-display text-h4 text-forest group-hover:underline group-hover:underline-offset-4">{b.event[locale] || b.event.en}</span>
              <span className="block wrap-anywhere">
                {b.eventDate ? formatDate(b.eventDate, locale, "full") : t("noDate")}
                {b.place ? `, ${b.place}` : ""}
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <StatusPill tone={TONES[b.step] ?? "info"}>{steps(b.step)}</StatusPill>
                <span className="text-small text-charcoal-muted tabular-nums">{b.number}</span>
              </span>
            </span>
            <ChevronRightIcon className="size-5 shrink-0 text-charcoal-muted" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
