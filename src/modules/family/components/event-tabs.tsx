"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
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
  const row = React.useRef<HTMLElement>(null);
  // On a narrow phone the row is wider than the screen: the part that is open must not stand cut off at its end.
  React.useEffect(() => {
    const nav = row.current;
    const tab = nav?.querySelector("[aria-current=page]");
    if (!nav || !tab) return;
    const [a, b] = [nav.getBoundingClientRect(), tab.getBoundingClientRect()];
    nav.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
  }, [here]);
  return (
    <nav ref={row} aria-label={t("label")} className="mb-8 flex max-w-full gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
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
