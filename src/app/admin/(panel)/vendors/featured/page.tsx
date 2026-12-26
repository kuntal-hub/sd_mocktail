import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { MoveButtons } from "@/components/admin/fields";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { ownerPage } from "@/lib/auth/page-guards";
import { moveFeaturedAction } from "@/modules/vendors/actions";
import { FeatureSwitch } from "@/modules/vendors/components/admin/feature-switch";
import { listWebsiteVendors, type WebsiteVendor } from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Featured vendors" };
export const instant = false;

/** Who comes first when customers compare vendors (CMP-05). */
export default async function FeaturedVendorsPage() {
  const owner = await ownerPage();
  const [vendors, services] = await Promise.all([listWebsiteVendors(owner), getTranslations({ locale: "en", namespace: "auth.services" })]);
  const featured = vendors.filter((v) => v.featured);
  const others = vendors.filter((v) => !v.featured);
  const row = (v: WebsiteVendor, moves?: React.ReactNode) => (
    <li key={v.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-4">
      <div className="min-w-0">
        <Link href={`/admin/vendors/${v.id}`} className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4">
          {v.name}
        </Link>
        <p className="text-small text-charcoal-muted">{v.serviceKeys.map((k) => services(k)).join(", ")}</p>
      </div>
      <div className="flex items-center gap-2">
        {moves}
        <FeatureSwitch id={v.id} name={v.name} featured={v.featured} />
      </div>
    </li>
  );
  return (
    <>
      <PageHeader title="Featured vendors" description="They come first when customers compare vendors, with the word “Featured” next to their name." />
      {vendors.length === 0 ? (
        <EmptyState
          title="No vendor is on the website yet"
          description="Open a vendor and switch on “Show on the website”. Then you can feature them here."
          action={
            <Button asChild>
              <Link href="/admin/vendors?status=approved">Approved vendors</Link>
            </Button>
          }
        />
      ) : (
        <>
          <PanelSection title="Featured" description="In the order visitors see them.">
            {featured.length === 0 ? (
              <p className="text-charcoal-muted">Nobody. Vendors are shown by name.</p>
            ) : (
              <ol className="divide-y divide-line rounded-panel border border-line bg-white">
                {featured.map((v, i) => row(v, <MoveButtons id={v.id} name={v.name} first={i === 0} last={i === featured.length - 1} action={moveFeaturedAction} />))}
              </ol>
            )}
          </PanelSection>
          {others.length > 0 ? (
            <PanelSection title="Also on the website">
              <ul className="divide-y divide-line rounded-panel border border-line bg-white">{others.map((v) => row(v))}</ul>
            </PanelSection>
          ) : null}
        </>
      )}
    </>
  );
}