import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { getServiceRecord } from "@/modules/catalog/admin-queries";
import { ArchiveServicePrice } from "@/modules/catalog/components/admin/catalog-decisions";
import { ServicePriceForm } from "@/modules/catalog/components/admin/service-price-form";
import type { ServicePriceForm as Values } from "@/modules/catalog/schema";
import { EMPTY_RULE } from "@/modules/pricing/rule-fields";
import { ruleForm } from "@/modules/pricing/rule-input";

export const metadata: Metadata = { title: "Service price" };
export const instant = false;

const newPrice = (serviceId: string, hasMain: boolean): Values => ({
  id: "",
  serviceId,
  version: 0,
  kind: hasMain ? "other" : "main",
  nameEn: "",
  nameBn: "",
  unitEn: "",
  unitBn: "",
  rule: { ...ruleForm(EMPTY_RULE), type: "FIXED" },
  vendorRate: "",
  additional: "",
  additionalLabelEn: "",
  additionalLabelBn: "",
  validFrom: "",
  validTo: "",
  active: true,
});

/** `priceId` "new" adds a price. */
export default async function ServicePricePage({ params }: PageProps<"/admin/services/[id]/prices/[priceId]">) {
  const owner = await ownerPage();
  const { id, priceId } = await params;
  const service = await getServiceRecord(owner, id);
  if (!service || service.status === "archived") notFound();
  const hasMain = service.prices.some((p) => p.kind === "main");
  const stored = service.prices.find((p) => p.id === priceId);
  if (!stored && priceId !== "new") notFound();
  const { summary: _summary, additionalPaise: _additional, ...price } = stored ?? { ...newPrice(id, hasMain), summary: "", additionalPaise: null };
  const name = service.form.nameEn;
  const removable = stored && (stored.kind !== "main" || !service.prices.some((p) => p.kind === "other"));
  return (
    <>
      <BackLink href={`/admin/services/${id}`}>{name}</BackLink>
      <PageHeader
        title={stored ? `Price of ${name}` : `Add a price to ${name}`}
        actions={removable ? <ArchiveServicePrice id={stored.id} serviceId={id} name={stored.nameEn || "this price"} /> : null}
      />
      <ServicePriceForm price={price} hasMain={hasMain} />
    </>
  );
}
