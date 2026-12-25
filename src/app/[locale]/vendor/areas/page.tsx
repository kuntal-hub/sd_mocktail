import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { vendorPage } from "@/lib/auth/page-guards";
import { AreasForm } from "@/modules/vendors/components/vendor-services";
import { getVendorProfile } from "@/modules/vendors/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.areas");
  return { title: t("title") };
}

export default async function VendorAreasPage() {
  const vendor = await vendorPage();
  const [profile, t] = await Promise.all([
    getVendorProfile(vendor, vendor.vendorId),
    getTranslations("vendor.areas"),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <AreasForm areaNotes={profile.areaNotes} version={profile.version} />
    </>
  );
}
