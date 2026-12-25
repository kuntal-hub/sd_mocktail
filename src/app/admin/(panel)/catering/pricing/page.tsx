import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { RatesForm } from "@/modules/catering/components/admin/rates-form";
import { getCateringRatesForm, listCateringVersions } from "@/modules/catering/queries";
import { getPricingConfig } from "@/modules/pricing/queries";

export const metadata: Metadata = { title: "Catering Pricing Manager" };
export const instant = false;

export default async function CateringPricingPage() {
  const owner = await ownerPage();
  const [values, versions, config] = await Promise.all([
    getCateringRatesForm(owner),
    listCateringVersions(owner),
    getPricingConfig(owner),
  ]);
  const current = versions[0];
  return (
    <>
      <PageHeader
        title="Catering Pricing Manager"
        description="What one plate costs the customer. Saving makes a new version; quotations you already sent keep their prices."
      />
      {current ? (
        <p className="mb-8 text-charcoal-muted">
          In use: version {current.versionNo}, saved on {formatDate(current.savedAt, "en")}.{" "}
          <Link href="/admin/pricing?view=history" className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
            Older versions
          </Link>
        </p>
      ) : null}
      <RatesForm values={values} config={config} />
    </>
  );
}
