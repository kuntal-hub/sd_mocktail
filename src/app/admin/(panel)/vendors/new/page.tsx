import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { VendorForm } from "@/modules/vendors/components/admin/vendor-form";

export const metadata: Metadata = { title: "Add vendor" };
export const instant = false;

export default async function NewVendorPage() {
  await ownerPage();
  return (
    <>
      <BackLink href="/admin/vendors">Vendors</BackLink>
      <PageHeader title="Add vendor" description="A vendor you add yourself is approved from the start." />
      <VendorForm />
    </>
  );
}
