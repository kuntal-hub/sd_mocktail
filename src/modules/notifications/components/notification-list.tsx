"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { formatDateTime } from "@/core/dates";
import { cn } from "@/lib/utils";
import { markReadAction } from "../actions";
import type { NotificationItem } from "../queries";

/** The person's notifications, newest first. Opening one marks it as read. `base` is "" or "/bn". */
export function NotificationList({ items, unread, base }: { items: NotificationItem[]; unread: number; base: string }) {
  const t = useTranslations("notifications");
  const locale = useLocale() as "en" | "bn";
  const [busy, start] = React.useTransition();
  if (items.length === 0) return <EmptyState title={t("empty")} description={t("emptyBody")} />;
  return (
    <div className="flex flex-col gap-4">
      {unread > 0 ? (
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          loading={busy}
          onClick={() => start(async () => void (await markReadAction("all")))}
        >
          {t("markAll")}
        </Button>
      ) : null}
      <ul className="divide-y divide-line rounded-panel border border-line bg-white">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-1 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {item.read ? null : (
                <span className="rounded-crisp bg-gold px-2 py-0.5 text-caption font-medium text-forest">{t("unread")}</span>
              )}
              <h2 className={cn("wrap-anywhere text-body text-forest", !item.read && "font-medium")}>{item.title}</h2>
            </div>
            <p className="wrap-anywhere">{item.body}</p>
            <div className="flex flex-wrap items-center gap-x-4">
              <time dateTime={item.at} className="text-small text-charcoal-muted">
                {formatDateTime(new Date(item.at), locale)}
              </time>
              {item.link ? (
                <a
                  href={`${base}${item.link}`}
                  aria-label={`${t("open")}: ${item.title}`}
                  className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4"
                  onClick={(event) => {
                    if (item.read || event.metaKey || event.ctrlKey) return;
                    event.preventDefault();
                    const { href } = event.currentTarget;
                    void markReadAction(item.id).finally(() => window.location.assign(href));
                  }}
                >
                  {t("open")}
                </a>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
