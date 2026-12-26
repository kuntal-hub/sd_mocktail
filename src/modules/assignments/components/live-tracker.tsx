"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Timeline } from "@/components/ui/timeline";
import { limits } from "@/config/limits";
import { formatDateTime, formatTime } from "@/core/dates";
import type { Tracker } from "../tracker-queries";

const MINUTE = 60_000;

/**
 * What has been reported on the day (§14.12). It asks for news every 15 seconds while the tab is
 * visible and says how old the last news is; it never claims to be live. `now` is the server's clock,
 * so a wrong clock on the phone does not matter.
 */
export function LiveTracker({ bookingId, initial, now }: { bookingId: string; initial: Tracker; now: number }) {
  const t = useTranslations("booking.day");
  const steps = useTranslations("booking.steps");
  const locale = useLocale() === "bn" ? "bn" : "en";
  const [seen, setSeen] = React.useState({ tracker: initial, now });
  const { tracker } = seen;
  const { stamp } = tracker;
  const over = tracker.state === "over";

  React.useEffect(() => {
    if (over) return;
    let stopped = false;
    const check = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/poll/tracker/${bookingId}?stamp=${encodeURIComponent(stamp)}`, { cache: "no-store" });
        if (stopped || !res.ok) return;
        const news = (await res.json()) as { now: number; tracker: Tracker | null };
        setSeen((old) => ({ now: news.now, tracker: news.tracker ?? old.tracker }));
      } catch {
        // Offline for a moment: the next check tries again.
      }
    };
    const timer = setInterval(check, limits.polling.trackerMs);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [bookingId, stamp, over]);

  const last = tracker.updatedAt ? new Date(tracker.updatedAt) : null;
  const minutes = last ? Math.max(0, Math.floor((seen.now - last.getTime()) / MINUTE)) : 0;
  const age = !last
    ? t("nothing")
    : minutes < 1
      ? t("justNow")
      : minutes < 60
        ? t("minutesAgo", { count: minutes })
        : minutes < 24 * 60
          ? t("hoursAgo", { count: Math.floor(minutes / 60) })
          : t("updatedOn", { when: formatDateTime(last, locale) });
  const current = tracker.steps.findIndex((s) => !s.at);
  return (
    <div className="flex max-w-xl flex-col gap-8">
      <p className="font-medium text-forest">{age}</p>
      <div aria-live="polite">
        <Timeline
          entries={tracker.steps.map((s, i) => ({
            id: s.step,
            title: steps(s.step as "vendor_arrived"),
            state: s.at ? ("done" as const) : i === current && !over ? ("current" as const) : ("upcoming" as const),
            time: s.at ? formatTime(new Date(s.at), locale) : undefined,
          }))}
        />
      </div>
      {tracker.photos.length > 0 ? (
        <section aria-labelledby="day-photos">
          <h2 id="day-photos" className="mb-3 font-display text-h4 text-forest">
            {t("photos")}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {tracker.photos.map((p) => (
              <li key={p.src}>
                {/* eslint-disable-next-line @next/next/no-img-element -- private, from our own address */}
                <img src={p.src} alt={t("photoAt", { time: formatTime(new Date(p.at), locale) })} loading="lazy" className="aspect-4/3 w-full rounded-panel bg-ivory-deep object-cover" />
                <p className="mt-1 text-small text-charcoal-muted">{formatTime(new Date(p.at), locale)}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {over ? null : <p className="text-small text-charcoal-muted">{t("how")}</p>}
    </div>
  );
}
