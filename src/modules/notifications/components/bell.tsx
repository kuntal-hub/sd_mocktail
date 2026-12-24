"use client";

import { BellIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { limits } from "@/config/limits";
import { cn } from "@/lib/utils";

/**
 * The bell with the number of unread notifications. It asks the server every 30 seconds while the tab
 * is visible, and at once when someone comes back to the tab (§17.4). `href` is a complete path.
 */
export function NotificationBell({ initial, href, className }: { initial: number; href: string; className?: string }) {
  const t = useTranslations("notifications");
  const [polled, setPolled] = React.useState<{ from: number; count: number } | null>(null);
  // A fresh number from the server (after reading one, for example) replaces the polled one.
  const count = polled && polled.from === initial ? polled.count : initial;

  React.useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/poll/notifications", { cache: "no-store" });
        if (stopped || !res.ok) return;
        const { unread } = (await res.json()) as { unread: number };
        setPolled({ from: initial, count: unread });
      } catch {
        // Offline for a moment: the next check tries again.
      }
    };
    const timer = setInterval(check, limits.polling.notificationsMs);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [initial]);

  return (
    // A plain link: the bell is used by the owner panel and by the translated panels.
    <a
      href={href}
      aria-label={t("bell", { count })}
      className={cn("relative inline-flex size-11 shrink-0 items-center justify-center rounded-pill", className)}
    >
      <BellIcon className="size-5.5" aria-hidden="true" />
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-1 right-0.5 min-w-5 rounded-pill bg-gold px-1 text-center text-caption leading-5 font-medium text-forest tabular-nums"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </a>
  );
}
