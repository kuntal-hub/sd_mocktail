import type { Metadata } from "next";
import { BusinessTabs } from "@/components/admin/business-tabs";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { LogoChoice } from "@/modules/business/components/admin/logo-choice";
import { BusinessProfileForm } from "@/modules/business/components/admin/profile-form";
import { getBrand, getBusinessProfile } from "@/modules/business/queries";

export const metadata: Metadata = { title: "Business Profile" };
export const instant = false;

export default async function BusinessProfilePage() {
  const owner = await ownerPage();
  const [profile, brand] = await Promise.all([getBusinessProfile(owner), getBrand(owner)]);
  return (
    <>
      <PageHeader title="Business Profile" description="Your name, logo and contact details." />
      <BusinessTabs current="details" />
      <PanelSection
        title="Logo"
        description="Used on the sign-in pages and in the panels. The browser tab icon and the picture for shared links stay as they are."
      >
        <LogoChoice logo={brand.logo} />
      </PanelSection>
      <div className="border-t border-line pt-8">
        <BusinessProfileForm profile={profile} />
      </div>
    </>
  );
}
