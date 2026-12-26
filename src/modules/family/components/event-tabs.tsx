"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "overview", path: "" },
  { key: "plan", path: "/timeline" },
  { key: "guests", path: "/guests" },
  { key: "family", path: "/family" },
] as const;

/** The parts of one event. Links, so each part has its own address. */
export function EventTabs({ eventId }: { eventId: string }) {
  const t = useTranslations("family.tabs");
  const here = usePathname();
  const base = `/account/events/${eventId}`;
  return (
    <nav aria-label={t("label")} className="mb-8 flex max-w-full gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
      {TABS.map(({ key, path }) => {
        const active = here === base + path;
        return (
          <Link
            key={key}
            href={base + path}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 border-transparent px-4 font-medium whitespace-nowrap text-charcoal-muted hover:text-forest",
              active && "border-forest text-forest",
            )}
          >
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
