import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { vendorPage } from "@/lib/auth/page-guards";
import { AreasForm } from "@/modules/vendors/components/vendor-services";
import { getVendorProfile, listAreaZones } from "@/modules/vendors/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.areas");
  return { title: t("title") };
}

export default async function VendorAreasPage() {
  const vendor = await vendorPage();
  const [profile, zones, t, locale] = await Promise.all([
    getVendorProfile(vendor, vendor.vendorId),
    listAreaZones(vendor),
    getTranslations("vendor.areas"),
    getLocale(),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <AreasForm
        areaNotes={profile.areaNotes}
        zoneIds={profile.zoneIds}
        zones={zones.map((z) => ({ id: z.id, name: z.name[locale === "bn" ? "bn" : "en"] || z.name.en }))}
        version={profile.version}
      />
    </>
  );
}
