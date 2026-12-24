import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/core/dates";
import { ownerPage } from "@/lib/auth/page-guards";
import { VendorDecisions } from "@/modules/vendors/components/admin/vendor-decisions";
import { VendorForm } from "@/modules/vendors/components/admin/vendor-form";
import { VendorStatusPill } from "@/modules/vendors/components/admin/vendor-status";
import { getVendorRecord } from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Vendor" };
export const instant = false;

export default async function VendorPage({ params }: PageProps<"/admin/vendors/[id]">) {
  const owner = await ownerPage();
  const vendor = await getVendorRecord(owner, (await params).id);
  if (!vendor) notFound();
  const kinds = await getTranslations({ locale: "en", namespace: "vendor.documents.kinds" });
  return (
    <>
      <BackLink href="/admin/vendors">Vendors</BackLink>
      <PageHeader
        title={vendor.businessName}
        description={`${vendor.registered ? "Registered on the website" : "Added by you, no login yet"}. In your list since ${formatDate(vendor.createdAt, "en")}.`}
      />
      <PanelSection title="Status">
        <div className="flex flex-col gap-4">
          <VendorStatusPill status={vendor.status} />
          {vendor.statusReason ? <p className="wrap-anywhere">Reason given: {vendor.statusReason}</p> : null}
          <VendorDecisions id={vendor.id} name={vendor.businessName} status={vendor.status} told={vendor.registered} />
        </div>
      </PanelSection>
      <PanelSection title="Documents" description="Private. Only you and this vendor can open them.">
        {vendor.documents.length === 0 ? (
          <p className="text-charcoal-muted">None uploaded.</p>
        ) : (
          <ul className="divide-y divide-line rounded-panel border border-line bg-white">
            {vendor.documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-4 p-4">
                <div className="min-w-0">
                  <h3 className="font-medium">{kinds(d.kind)}</h3>
                  <p className="text-small wrap-anywhere text-charcoal-muted">
                    {d.name ?? "The file is missing"}, {formatDate(new Date(d.uploadedAt), "en")}
                  </p>
                </div>
                {d.name ? (
                  <a
                    href={`/api/files/${d.id}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open ${kinds(d.kind)}: ${d.name} (opens in a new tab)`}
                    className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4"
                  >
                    Open
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </PanelSection>
      <PanelSection title="Details">
        <VendorForm vendor={vendor} />
      </PanelSection>
    </>
  );
}
