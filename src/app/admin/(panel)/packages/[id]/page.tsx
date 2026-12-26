import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { listDishOptions } from "@/modules/food/admin-queries";
import { getPackageFormChoices, getPackageRecord } from "@/modules/packages/admin-queries";
import { PackageStatusPill } from "@/modules/packages/components/admin/names";
import { PackageDecisions } from "@/modules/packages/components/admin/package-decisions";
import { PackageForm } from "@/modules/packages/components/admin/package-form";
import { PackagePictures } from "@/modules/packages/components/admin/package-pictures";
import { PriceCheck } from "@/modules/packages/components/admin/price-check";

export const metadata: Metadata = { title: "Package" };
export const instant = false;

export default async function PackagePage({ params }: PageProps<"/admin/packages/[id]">) {
  const owner = await ownerPage();
  const [pkg, dishes, choices] = await Promise.all([
    getPackageRecord(owner, (await params).id),
    listDishOptions(owner),
    getPackageFormChoices(owner),
  ]);
  if (!pkg) notFound();
  const { form, status, check } = pkg;
  return (
    <>
      <BackLink href="/admin/packages">Packages</BackLink>
      <PageHeader title={form.nameEn} />
      <PanelSection title="Status">
        <div className="flex flex-col gap-4">
          <span className="flex flex-wrap gap-2">
            <PackageStatusPill status={status} />
            {check.belowCost ? <StatusPill tone="danger">Below cost</StatusPill> : null}
          </span>
          {pkg.isCateringBase ? (
            <p>This is the starting package for catering on its own. Check the menu, enter a base price and put it on the website.</p>
          ) : null}
          <PackageDecisions id={form.id} name={form.nameEn} status={status} priced={form.basePrice !== ""} />
        </div>
      </PanelSection>
      {status === "archived" ? null : (
        <>
          <PanelSection title="Pictures" description="Customers see these on the page of the package.">
            <PackagePictures packageId={form.id} images={pkg.images} />
          </PanelSection>
          <PackageForm pkg={form} dishes={dishes} choices={choices} check={<PriceCheck check={check} specialRateWaits={pkg.specialRateWaits} />} />
        </>
      )}
    </>
  );
}
