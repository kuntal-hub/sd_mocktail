import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { PanelShell } from "@/components/panel/panel-shell";
import { vendorPage } from "@/lib/auth/page-guards";
import { NotificationBell } from "@/modules/notifications/components/bell";
import { unreadCount } from "@/modules/notifications/queries";

export const metadata: Metadata = { robots: { index: false, follow: false } };
/** Waits for the session check instead of showing a half-empty panel first (D-094). */
export const instant = false;

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const vendor = await vendorPage({ anyStatus: true });
  const locked = vendor.vendorStatus !== "approved";
  const [locale, unread] = await Promise.all([getLocale(), locked ? 0 : unreadCount(vendor)]);
  return (
    <PanelShell
      area="vendor"
      locked={locked}
      actions={locked ? null : <NotificationBell initial={unread} href={`/${locale}/vendor/notifications`} />}
    >
      {children}
    </PanelShell>
  );
}
