import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { CustomerForm } from "@/modules/customers/components/admin/customer-form";

export const metadata: Metadata = { title: "Add customer" };
export const instant = false;

export default async function NewCustomerPage() {
  await ownerPage();
  return (
    <>
      <BackLink href="/admin/customers">Customers</BackLink>
      <PageHeader title="Add customer" description="For people who contact you by phone or in person." />
      <CustomerForm />
    </>
  );
}
