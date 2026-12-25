import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PageHeader } from "@/components/ui/page-header";
import { ownerPage } from "@/lib/auth/page-guards";
import { listEventTypes } from "@/modules/catalog/queries";
import { getDiscountForm } from "@/modules/pricing/admin-queries";
import { DiscountForm } from "@/modules/pricing/components/admin/discount-form";
import type { DiscountForm as Values } from "@/modules/pricing/schema";

export const metadata: Metadata = { title: "Discount" };
export const instant = false;

const NEW: Values = {
  id: "",
  version: 0,
  nameEn: "",
  nameBn: "",
  kind: "percent",
  percent: "",
  amount: "",
  cap: "",
  minOrder: "",
  validFrom: "",
  validTo: "",
  eventTypeIds: [],
  active: true,
};

/** `id` "new" adds a discount. */
export default async function DiscountPage({ params }: PageProps<"/admin/pricing/discounts/[id]">) {
  const owner = await ownerPage();
  const { id } = await params;
  const [discount, eventTypes] = await Promise.all([id === "new" ? NEW : getDiscountForm(owner, id), listEventTypes(owner)]);
  if (!discount) notFound();
  return (
    <>
      <BackLink href="/admin/pricing?view=discounts">Discounts</BackLink>
      <PageHeader title={discount.nameEn || "Add discount"} />
      <DiscountForm discount={discount} eventTypes={eventTypes.map((e) => ({ id: e.id, name: e.name.en }))} />
    </>
  );
}
