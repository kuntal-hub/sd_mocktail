import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { PanelShell } from "@/components/panel/panel-shell";
import { AppProviders } from "@/components/providers";
import { vendorPage } from "@/lib/auth/page-guards";
import { brandName, getBrand } from "@/modules/business/queries";
import { NotificationBell } from "@/modules/notifications/components/bell";
import { unreadCount } from "@/modules/notifications/queries";

export const metadata: Metadata = { robots: { index: false, follow: false } };
/** Waits for the session check instead of showing a half-empty panel first (D-094). */
export const instant = false;
/** Nothing is fetched ahead for signed-in pages: each one asks the database, and every save would fetch them all again (D-127). */
export const prefetch = "force-disabled";

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const vendor = await vendorPage({ anyStatus: true });
  const locked = vendor.vendorStatus !== "approved";
  const [locale, unread, brand] = await Promise.all([getLocale(), locked ? 0 : unreadCount(vendor), getBrand(vendor)]);
  return (
    <AreaMessages>
      <PanelShell
        area="vendor"
        brand={{ name: brandName(brand, locale === "bn" ? "bn" : "en"), logo: brand.logo }}
        locked={locked}
        actions={locked ? null : <NotificationBell initial={unread} href={`/${locale}/vendor/notifications`} />}
      >
        <AppProviders>{children}</AppProviders>
      </PanelShell>
    </AreaMessages>
  );
}
