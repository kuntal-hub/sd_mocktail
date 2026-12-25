import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { formatINR } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { getServiceRecord, listCategoryOptions, listZoneOptions } from "@/modules/catalog/admin-queries";
import { ServiceDecisions } from "@/modules/catalog/components/admin/catalog-decisions";
import { ServiceForm } from "@/modules/catalog/components/admin/service-form";
import { ServicePictures } from "@/modules/catalog/components/admin/service-pictures";
import { ServiceStatusPill } from "@/modules/catalog/components/admin/service-status";
import { MAX_SERVICE_IMAGES } from "@/modules/catalog/constants";

export const metadata: Metadata = { title: "Service" };
export const instant = false;

export default async function ServicePage({ params }: PageProps<"/admin/services/[id]">) {
  const owner = await ownerPage();
  const { id } = await params;
  const [service, categories, zones] = await Promise.all([
    getServiceRecord(owner, id),
    listCategoryOptions(owner),
    listZoneOptions(owner),
  ]);
  if (!service) notFound();
  const { form, status, prices, images } = service;
  const path = `/admin/services/${id}`;
  return (
    <>
      <BackLink href="/admin/services">Services</BackLink>
      <PageHeader
        title={form.nameEn}
        actions={
          status === "active" ? (
            <Button asChild variant="secondary">
              <a href={`/en/services/${service.categorySlug}/${service.slug}`} target="_blank" rel="noreferrer">
                See it on the website
              </a>
            </Button>
          ) : null
        }
      />
      <PanelSection title="Status">
        <div className="flex flex-col gap-4">
          <ServiceStatusPill status={status} />
          <ServiceDecisions id={id} name={form.nameEn} status={status} />
        </div>
      </PanelSection>
      <PanelSection title="Prices" description="Without a price, customers see “Price on Request”.">
        <div className="flex flex-col items-start gap-4">
          {prices.length > 0 ? (
            <ul className="w-full divide-y divide-line rounded-panel border border-line bg-white">
              {prices.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4">
                  <div className="min-w-0">
                    <p className="font-medium">{p.summary}</p>
                    <p className="text-small text-charcoal-muted">
                      {p.nameEn || form.nameEn}
                      {p.additionalPaise ? `, plus ${formatINR(p.additionalPaise)} ${p.additionalLabelEn || "additional charge"}` : ""}
                    </p>
                    <p className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge>{p.kind === "main" ? "Main price" : p.kind === "option" ? "Extra" : "Another price"}</Badge>
                      {p.active ? null : <Badge variant="outline">Not in use</Badge>}
                    </p>
                  </div>
                  <Link
                    href={`${path}/prices/${p.id}`}
                    aria-label={`Change the price ${p.nameEn || form.nameEn}`}
                    className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4"
                  >
                    Change
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>No price yet. Customers see “Price on Request”.</p>
          )}
          {status === "archived" ? null : (
            <Button asChild variant="secondary">
              <Link href={`${path}/prices/new`}>Add a price</Link>
            </Button>
          )}
        </div>
      </PanelSection>
      {status === "archived" ? null : (
        <>
          <PanelSection title="Pictures">
            <ServicePictures serviceId={id} images={images} max={MAX_SERVICE_IMAGES} />
          </PanelSection>
          <PanelSection title="Details">
            <ServiceForm service={form} categories={categories} zones={zones} />
          </PanelSection>
        </>
      )}
    </>
  );
}
