import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { PartnerForm } from "@/modules/partnership/components/admin/partner-form";

export const metadata: Metadata = { title: "Add partner" };
export const instant = false;

export default async function NewPartnerPage() {
  await ownerPage();
  return (
    <>
      <BackLink href="/admin/partners">Partners</BackLink>
      <PageHeader title="Add partner" description="This is only a record. Partners cannot sign in." />
      <PartnerForm />
    </>
  );
}
