import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { vendorPage } from "@/lib/auth/page-guards";
import { AccountSecurity } from "@/modules/users/components/account-security";
import { VendorDetailsForm } from "@/modules/vendors/components/vendor-details-form";
import { getVendorProfile } from "@/modules/vendors/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: t("title") };
}

export default async function VendorProfilePage() {
  const vendor = await vendorPage();
  const profile = await getVendorProfile(vendor, vendor.vendorId);
  const [t, v, services] = await Promise.all([
    getTranslations("account"),
    getTranslations("vendor.account"),
    getTranslations("auth.services"),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={v("lead")} />
      <PanelSection title={v("business")} description={v("businessLead")}>
        <p className="wrap-anywhere text-lead">{profile.businessName}</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {profile.serviceKeys.map((key) => (
            <li key={key}>
              <Badge>{services(key)}</Badge>
            </li>
          ))}
        </ul>
      </PanelSection>
      <PanelSection title={t("details.title")}>
        <VendorDetailsForm profile={profile} language={vendor.locale} />
      </PanelSection>
      <PanelSection title={t("security.title")}>
        <AccountSecurity />
      </PanelSection>
    </>
  );
}
