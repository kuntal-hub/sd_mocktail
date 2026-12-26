import type { Metadata } from "next";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { ownerPage } from "@/lib/auth/page-guards";
import { ReferralSettingsForm } from "@/modules/referrals/components/admin/referral-settings-form";
import { RewardList } from "@/modules/referrals/components/admin/reward-list";
import { getReferralSettings, listReferrals } from "@/modules/referrals/queries";

export const metadata: Metadata = { title: "Referrals" };
export const instant = false;

export default async function ReferralsPage() {
  const owner = await ownerPage();
  const [settings, rows] = await Promise.all([getReferralSettings(owner), listReferrals(owner)]);
  return (
    <>
      <PageHeader title="Referrals" description="Customers who told friends about you. A reward counts once: as a commission or as a lower price, never both." />
      <PanelSection title="Rewards">
        {rows.length > 0 ? (
          <RewardList rows={rows} />
        ) : (
          <EmptyState title="No referrals yet" description={settings.enabled ? "They appear here when a new customer enters a friend’s code." : "Referrals are switched off. Switch them on below if you want to offer rewards."} />
        )}
      </PanelSection>
      <PanelSection title="Settings">
        <ReferralSettingsForm key={settings.version} settings={settings} />
      </PanelSection>
    </>
  );
}
