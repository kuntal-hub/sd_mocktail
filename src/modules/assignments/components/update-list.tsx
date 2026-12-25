"use client";

import { useLocale, useTranslations } from "next-intl";
import { Timeline } from "@/components/ui/timeline";
import { formatDateTime } from "@/core/dates";
import type { WorkUpdate } from "../queries";

/** What the vendor reported, with their notes and photos. For the vendor and the owner only. */
export function UpdateList({ updates }: { updates: WorkUpdate[] }) {
  const t = useTranslations("assignment.report");
  const steps = useTranslations("booking.steps");
  const locale = useLocale() === "bn" ? "bn" : "en";
  return (
    <Timeline
      entries={updates.map((u) => ({
        id: u.id,
        title: u.step === "progress_note" ? t("onlyNote") : steps(u.step),
        state: "done" as const,
        time: formatDateTime(new Date(u.at), locale),
        detail:
          u.note || u.photo ? (
            <span className="flex flex-col gap-2">
              {u.note ? <span className="whitespace-pre-line wrap-anywhere">{u.note}</span> : null}
              {u.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- private, from our own address
                <img src={u.photo} alt={t("photoAlt")} loading="lazy" className="aspect-4/3 w-full max-w-60 rounded-panel bg-ivory-deep object-cover" />
              ) : null}
            </span>
          ) : undefined,
      }))}
    />
  );
}
