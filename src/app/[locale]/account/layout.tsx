import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { PanelShell } from "@/components/panel/panel-shell";
import { customerPage } from "@/lib/auth/page-guards";
import { NotificationBell } from "@/modules/notifications/components/bell";
import { unreadCount } from "@/modules/notifications/queries";

export const metadata: Metadata = { robots: { index: false, follow: false } };
/** Waits for the session check instead of showing a half-empty panel first (D-094). */
export const instant = false;

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const customer = await customerPage();
  const [locale, unread] = await Promise.all([getLocale(), unreadCount(customer)]);
  return (
    <PanelShell area="account" actions={<NotificationBell initial={unread} href={`/${locale}/account/notifications`} />}>
      {children}
    </PanelShell>
  );
}
