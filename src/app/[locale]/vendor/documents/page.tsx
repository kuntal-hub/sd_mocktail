import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { vendorPage } from "@/lib/auth/page-guards";
import { AddDocument, DocumentList } from "@/modules/vendors/components/documents";
import { listVendorDocuments } from "@/modules/vendors/queries";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("vendor.documents");
  return { title: t("title") };
}

export default async function VendorDocumentsPage() {
  const vendor = await vendorPage();
  const documents = await listVendorDocuments(vendor, vendor.vendorId);
  const t = await getTranslations("vendor.documents");
  return (
    <>
      <PageHeader title={t("title")} description={t("lead")} />
      <PanelSection title={t("add")}>
        <AddDocument count={documents.length} />
      </PanelSection>
      <PanelSection title={t("list")}>
        <DocumentList documents={documents} />
      </PanelSection>
    </>
  );
}
