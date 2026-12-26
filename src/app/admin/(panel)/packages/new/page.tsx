import type { Metadata } from "next";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { listDishOptions } from "@/modules/food/admin-queries";
import { getPackageFormChoices, NEW_PACKAGE } from "@/modules/packages/admin-queries";
import { PackageForm } from "@/modules/packages/components/admin/package-form";

export const metadata: Metadata = { title: "New package" };
export const instant = false;

export default async function NewPackagePage() {
  const owner = await ownerPage();
  const [dishes, choices] = await Promise.all([listDishOptions(owner), getPackageFormChoices(owner)]);
  return (
    <>
      <BackLink href="/admin/packages">Packages</BackLink>
      <PageHeader title="New package" description="It is a draft until you put it on the website. To start from another package, open that one and make a copy." />
      <PackageForm pkg={NEW_PACKAGE} dishes={dishes} choices={choices} />
    </>
  );
}
