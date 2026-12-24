import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import type { Actor } from "@/lib/auth/guards";
import { listNotifications } from "../queries";
import { NotificationList } from "./notification-list";

/** `?page=` from the address bar: a whole number from 1, anything else is page 1. */
export function pageNumber(value: string | string[] | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}

/** The notifications screen of the customer and vendor panels. `path` is the page's own address. */
export async function NotificationsPage({ actor, page, path, locale }: { actor: Actor; page: number; path: string; locale: "en" | "bn" }) {
  const t = await getTranslations("notifications");
  const { items, totalPages, unread } = await listNotifications({ ...actor, locale }, page);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("lead")} className="pb-0" />
      <NotificationList items={items} unread={unread} base={`/${locale}`} />
      <Pagination page={page} totalPages={totalPages} hrefFor={(p) => `/${locale}${path}?page=${p}`} />
    </div>
  );
}
