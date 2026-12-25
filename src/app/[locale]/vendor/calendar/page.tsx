import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { addDays, toLocalDate } from "@/core/dates";
import { CALENDAR_DAYS_AHEAD } from "@/core/vendor-work";
import { vendorPage } from "@/lib/auth/page-guards";
import { MarkedDays, VendorCalendar } from "@/modules/vendors/components/vendor-calendar";
import { listMarkedDays } from "@/modules/vendors/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.calendar");
  return { title: t("title") };
}

export default async function VendorCalendarPage() {
  const vendor = await vendorPage();
  const today = toLocalDate();
  const last = addDays(today, CALENDAR_DAYS_AHEAD);
  const [days, t] = await Promise.all([
    listMarkedDays(vendor, vendor.vendorId, today, last),
    getTranslations("vendor.calendar"),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <PanelSection title={t("pick")} description={t("pickLead")}>
        <VendorCalendar days={days} min={today} max={last} />
      </PanelSection>
      <PanelSection title={t("list")} description={t("listLead")}>
        <MarkedDays days={days} />
      </PanelSection>
    </>
  );
}
