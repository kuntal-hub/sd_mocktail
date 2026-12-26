import { Types } from "mongoose";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BackLink } from "@/components/admin/back-link";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { addDays, formatDate, toLocalDate } from "@/core/dates";
import { SERVICE_KEYS, type ServiceKey } from "@/core/service-types";
import { type DayState, dayRanges } from "@/core/vendor-work";
import { ownerPage } from "@/lib/auth/page-guards";
import { pastWork } from "@/modules/assignments/queries";
import { PublicProfileForm } from "@/modules/vendors/components/admin/public-profile-form";
import { VendorDecisions } from "@/modules/vendors/components/admin/vendor-decisions";
import { VendorForm } from "@/modules/vendors/components/admin/vendor-form";
import { VendorStatusPill } from "@/modules/vendors/components/admin/vendor-status";
import { PortfolioReview, RateReview, ServiceReview } from "@/modules/vendors/components/admin/vendor-review";
import {
  getServiceRequest,
  getVendorRecord,
  listAreaZones,
  listMarkedDays,
  listPortfolio,
  listVendorRates,
} from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Vendor" };
export const instant = false;

const DAY_LABELS: Record<DayState, string> = { available: "Available", busy: "Busy", blocked: "Not working" };

export default async function VendorPage({ params }: PageProps<"/admin/vendors/[id]">) {
  const owner = await ownerPage();
  const vendor = await getVendorRecord(owner, (await params).id);
  if (!vendor) notFound();
  const id = new Types.ObjectId(vendor.id);
  const today = toLocalDate();
  const [past, zones, kinds, services, rates, request, photos, days] = await Promise.all([
    pastWork(owner, [id]),
    listAreaZones(owner),
    getTranslations({ locale: "en", namespace: "vendor.documents.kinds" }),
    getTranslations({ locale: "en", namespace: "auth.services" }),
    listVendorRates(owner, id),
    getServiceRequest(owner, id),
    listPortfolio(owner, id),
    listMarkedDays(owner, id, today, addDays(today, 92)),
  ]);
  const work = past.get(vendor.id)!;
  const served = zones.filter((z) => vendor.zoneIds.includes(z.id)).map((z) => z.name.en);
  const serviceNames = Object.fromEntries(SERVICE_KEYS.map((key) => [key, services(key)]));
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
      <PanelSection title="Work for you">
        {work.answered === 0 ? (
          <p className="text-charcoal-muted">No request answered yet.</p>
        ) : (
          <p>
            {work.completed} {work.completed === 1 ? "job" : "jobs"} finished. Said yes to {work.accepted} of {work.answered} requests.
            {work.rating ? ` Customers rated their services ${work.rating.value} out of 5, from ${work.rating.count} ${work.rating.count === 1 ? "rating" : "ratings"}.` : ""}
          </p>
        )}
        {served.length > 0 ? <p className="mt-2">Serves: {served.join(", ")}.</p> : null}
      </PanelSection>
      {vendor.status === "approved" ? (
        <PanelSection title="On the website" description="What visitors read when they compare vendors.">
          {/* One price for each service: with another list of services the form begins anew, so no price moves to another row. */}
          <PublicProfileForm key={vendor.website.prices.map((p) => p.serviceKey).join()} profile={vendor.website} services={serviceNames as Record<ServiceKey, string>} />
          {vendor.website.published ? (
            <Link href="/admin/vendors/featured" className="mt-4 inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
              {vendor.website.featured ? "Featured. Change the order" : "Feature them"}
            </Link>
          ) : null}
        </PanelSection>
      ) : null}
      <PanelSection
        title="Services and rates"
        description="What they do, and what they charge you. Customers never see this, and it never changes your prices."
      >
        <div className="flex flex-col gap-5">
          <p>{vendor.serviceKeys.map((key) => services(key)).join(", ")}</p>
          {request ? <ServiceReview vendorId={vendor.id} request={request} services={serviceNames} /> : null}
          <RateReview rates={rates} services={serviceNames} />
        </div>
      </PanelSection>
      <PanelSection title="Photos of their work" description="A photo may be shown to customers only after you approve it.">
        <PortfolioReview photos={photos} services={serviceNames} />
      </PanelSection>
      <PanelSection title="Calendar" description="The days they marked for the next three months.">
        {days.length === 0 ? (
          <p className="text-charcoal-muted">No days marked. Ask them before you count on a day.</p>
        ) : (
          <ul className="divide-y divide-line rounded-panel border border-line bg-white">
            {dayRanges(days).map((r) => (
              <li key={r.from} className="flex flex-wrap justify-between gap-x-4 px-4 py-3">
                <span className="tabular-nums">
                  {formatDate(r.from, "en")}
                  {r.to === r.from ? "" : ` to ${formatDate(r.to, "en")}`}
                </span>
                <span className="text-charcoal-muted">{r.fromWork ? "Work from you" : DAY_LABELS[r.state]}</span>
              </li>
            ))}
          </ul>
        )}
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
