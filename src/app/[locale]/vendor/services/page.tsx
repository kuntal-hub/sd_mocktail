import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { vendorPage } from "@/lib/auth/page-guards";
import { RateCard } from "@/modules/vendors/components/vendor-rates";
import { MyServices } from "@/modules/vendors/components/vendor-services";
import { getServiceRequest, getVendorProfile, listVendorRates } from "@/modules/vendors/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.services");
  return { title: t("title") };
}

export default async function VendorServicesPage() {
  const vendor = await vendorPage();
  const [{ serviceKeys }, request, rates, t, r] = await Promise.all([
    getVendorProfile(vendor, vendor.vendorId),
    getServiceRequest(vendor, vendor.vendorId),
    listVendorRates(vendor, vendor.vendorId),
    getTranslations("vendor.services"),
    getTranslations("vendor.rates"),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <PanelSection title={t("mine")} description={t("mineLead")}>
        <MyServices services={serviceKeys} request={request} />
      </PanelSection>
      <PanelSection title={r("title")} description={r("lead")}>
        <RateCard rates={rates} services={serviceKeys} />
      </PanelSection>
    </>
  );
}
