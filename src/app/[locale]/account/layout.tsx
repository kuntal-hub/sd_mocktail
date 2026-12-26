import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { AreaMessages } from "@/components/area-messages";
import { PanelShell } from "@/components/panel/panel-shell";
import { AppProviders } from "@/components/providers";
import { customerPage } from "@/lib/auth/page-guards";
import { brandName, getBrand } from "@/modules/business/queries";
import { NotificationBell } from "@/modules/notifications/components/bell";
import { unreadCount } from "@/modules/notifications/queries";
import { getReferralRules } from "@/modules/referrals/queries";

export const metadata: Metadata = { robots: { index: false, follow: false } };
/** Waits for the session check instead of showing a half-empty panel first (D-094). */
export const instant = false;
/** Nothing is fetched ahead for signed-in pages: each one asks the database, and every save would fetch them all again (D-127). */
export const prefetch = "force-disabled";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const customer = await customerPage();
  const [locale, unread, brand, rewards] = await Promise.all([getLocale(), unreadCount(customer), getBrand(customer), getReferralRules(customer)]);
  return (
    <AreaMessages>
      <PanelShell
        area="account"
        hidden={rewards ? undefined : "referrals"}
        brand={{ name: brandName(brand, locale === "bn" ? "bn" : "en"), logo: brand.logo }}
        actions={<NotificationBell initial={unread} href={`/${locale}/account/notifications`} />}
      >
        <AppProviders>{children}</AppProviders>
      </PanelShell>
    </AreaMessages>
  );
}
