import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { vendorPage } from "@/lib/auth/page-guards";
import { AddPhoto, PhotoList } from "@/modules/vendors/components/vendor-portfolio";
import { getVendorProfile, listPortfolio } from "@/modules/vendors/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.portfolio");
  return { title: t("title") };
}

export default async function VendorPortfolioPage() {
  const vendor = await vendorPage();
  const [{ serviceKeys }, photos, t] = await Promise.all([
    getVendorProfile(vendor, vendor.vendorId),
    listPortfolio(vendor, vendor.vendorId),
    getTranslations("vendor.portfolio"),
  ]);
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <PanelSection title={t("add")} description={t("addLead")}>
        <AddPhoto count={photos.length} services={serviceKeys} />
      </PanelSection>
      <PanelSection title={t("list")}>
        <PhotoList photos={photos} />
      </PanelSection>
    </>
  );
}
