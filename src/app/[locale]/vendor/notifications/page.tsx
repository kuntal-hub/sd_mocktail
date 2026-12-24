import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { vendorPage } from "@/lib/auth/page-guards";
import type { Locale } from "@/lib/i18n/routing";
import { pageNumber } from "@/lib/page-number";
import { NotificationsPage } from "@/modules/notifications/components/notifications-page";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notifications");
  return { title: t("title") };
}

export default async function VendorNotificationsPage({ searchParams }: PageProps<"/[locale]/vendor/notifications">) {
  const actor = await vendorPage();
  const locale = (await getLocale()) as Locale;
  return (
    <NotificationsPage
      actor={actor}
      locale={locale}
      page={pageNumber((await searchParams).page)}
      path="/vendor/notifications"
    />
  );
}
