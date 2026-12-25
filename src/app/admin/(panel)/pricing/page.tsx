import type { Metadata } from "next";
import Link from "next/link";
import { ViewTabs } from "@/components/admin/view-tabs";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/core/dates";
import { formatBp, formatINR } from "@/core/money";
import type { OwnerActor } from "@/lib/auth/guards";
import { ownerPage } from "@/lib/auth/page-guards";
import { listAllServicePrices } from "@/modules/catalog/admin-queries";
import { ServiceStatusPill } from "@/modules/catalog/components/admin/service-status";
import { listCateringVersions } from "@/modules/catering/queries";
import { getTaxForm, listDiscounts, listZones } from "@/modules/pricing/admin-queries";
import { TaxForm } from "@/modules/pricing/components/admin/tax-form";
import { ruleText } from "@/modules/pricing/rule-text";

export const metadata: Metadata = { title: "Pricing Management" };
export const instant = false;

const PATH = "/admin/pricing";
const VIEWS = [
  { key: "services", label: "Service prices", href: PATH },
  { key: "zones", label: "Areas and transport", href: `${PATH}?view=zones` },
  { key: "discounts", label: "Discounts", href: `${PATH}?view=discounts` },
  { key: "tax", label: "Tax", href: `${PATH}?view=tax` },
  { key: "history", label: "Older plate rates", href: `${PATH}?view=history` },
] as const;
const nameLink = "inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4";

export default async function PricingPage({ searchParams }: PageProps<"/admin/pricing">) {
  const owner = await ownerPage();
  const { view: wanted } = await searchParams;
  const view = VIEWS.find((v) => v.key === wanted)?.key ?? "services";
  const add = { zones: ["Add area", "zones"], discounts: ["Add discount", "discounts"] } as const;
  const button = view === "zones" || view === "discounts" ? add[view] : null;
  return (
    <>
      <PageHeader
        title="Pricing Management"
        description="Every price outside the plate rates. An empty price is shown as “Price on Request”."
        actions={
          button ? (
            <Button asChild>
              <Link href={`${PATH}/${button[1]}/new`}>{button[0]}</Link>
            </Button>
          ) : (
            <Button asChild variant="secondary">
              <Link href="/admin/catering/pricing">Plate rates</Link>
            </Button>
          )
        }
      />
      <ViewTabs label="Pricing pages" current={view} tabs={[...VIEWS]} />
      {view === "services" ? <Services owner={owner} /> : null}
      {view === "zones" ? <Zones owner={owner} /> : null}
      {view === "discounts" ? <Discounts owner={owner} /> : null}
      {view === "tax" ? <TaxForm tax={await getTaxForm(owner)} /> : null}
      {view === "history" ? <History owner={owner} /> : null}
    </>
  );
}

async function Services({ owner }: { owner: OwnerActor }) {
  const services = await listAllServicePrices(owner);
  const missing = services.filter((s) => s.status === "active" && s.prices.length === 0).length;
  return (
    <>
      {missing > 0 ? (
        <p className="mb-4 max-w-measure text-charcoal-muted">
          {missing === 1 ? "1 service on the website has" : `${missing} services on the website have`} no price yet. Customers see
          “Price on Request” there.
        </p>
      ) : null}
      <ResponsiveTable
        caption="Services and their prices"
        rows={services}
        rowKey={(s) => s.id}
        empty={<EmptyState title="No services yet" />}
        columns={[
          {
            key: "name",
            header: "Service",
            primary: true,
            cell: (s) => (
              <Link href={`/admin/services/${s.id}`} className={nameLink}>
                {s.name}
              </Link>
            ),
          },
          {
            key: "prices",
            header: "Prices",
            cell: (s) =>
              s.prices.length === 0 ? (
                <span className="text-charcoal-muted">Price on Request</span>
              ) : (
                <ul className="flex flex-col gap-1">
                  {s.prices.map((p) => (
                    <li key={p.id}>
                      {ruleText(p)}
                      {p.name || p.isOption || !p.active ? (
                        <span className="text-charcoal-muted">
                          {` (${[p.name, p.isOption && "extra", !p.active && "not in use"].filter(Boolean).join(", ")})`}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ),
          },
          { key: "status", header: "Status", cell: (s) => <ServiceStatusPill status={s.status} /> },
        ]}
      />
    </>
  );
}

async function Zones({ owner }: { owner: OwnerActor }) {
  const zones = await listZones(owner);
  return (
    <ResponsiveTable
      caption="Areas and transport prices"
      rows={zones}
      rowKey={(z) => z.id}
      empty={
        <EmptyState
          title="No areas yet"
          description="Add the areas you serve. Each can have its own transport price, and you choose which ones the website shows."
        />
      }
      columns={[
        {
          key: "name",
          header: "Area",
          primary: true,
          cell: (z) => (
            <Link href={`${PATH}/zones/${z.id}`} className={nameLink}>
              {z.name}
            </Link>
          ),
        },
        { key: "places", header: "Places and PINs", numeric: true, cell: (z) => z.places },
        { key: "transport", header: "Transport", cell: (z) => z.transport ?? "Price on Request" },
        { key: "public", header: "Website", cell: (z) => (z.showPublicly && z.active ? "Shown" : "Not shown") },
        {
          key: "active",
          header: "Status",
          cell: (z) => <StatusPill tone={z.active ? "success" : "neutral"}>{z.active ? "In use" : "Not in use"}</StatusPill>,
        },
      ]}
    />
  );
}

async function Discounts({ owner }: { owner: OwnerActor }) {
  const discounts = await listDiscounts(owner);
  return (
    <>
      <p className="mb-4 max-w-measure text-charcoal-muted">
        Given automatically when an estimate fits. When several fit, the customer gets the best one, never two together. Packages
        have their own offers.
      </p>
      <ResponsiveTable
        caption="Discounts"
        rows={discounts}
        rowKey={(d) => d.id}
        empty={<EmptyState title="No discounts" description="Prices are shown without any deduction." />}
        columns={[
          {
            key: "name",
            header: "Discount",
            primary: true,
            cell: (d) => (
              <Link href={`${PATH}/discounts/${d.id}`} className={nameLink}>
                {d.name}
              </Link>
            ),
          },
          {
            key: "value",
            header: "Off",
            numeric: true,
            cell: (d) => {
              const value = d.kind === "percent" ? formatBp(d.valueBp ?? 0) : formatINR(d.valuePaise ?? 0);
              return d.capPaise === null ? value : `${value}, at most ${formatINR(d.capPaise)}`;
            },
          },
          { key: "min", header: "Orders from", numeric: true, cell: (d) => (d.minOrderPaise === null ? "Any" : formatINR(d.minOrderPaise)) },
          {
            key: "dates",
            header: "Days",
            cell: (d) =>
              d.validFrom || d.validTo
                ? [d.validFrom && `from ${formatDate(d.validFrom, "en")}`, d.validTo && `until ${formatDate(d.validTo, "en")}`]
                    .filter(Boolean)
                    .join(" ")
                : "Always",
          },
          {
            key: "active",
            header: "Status",
            cell: (d) => <StatusPill tone={d.active ? "success" : "neutral"}>{d.active ? "In use" : "Not in use"}</StatusPill>,
          },
        ]}
      />
    </>
  );
}

async function History({ owner }: { owner: OwnerActor }) {
  const versions = await listCateringVersions(owner);
  return (
    <>
      <p className="mb-4 max-w-measure text-charcoal-muted">
        Every time you save plate rates or catering types, the old version stays here. All other price changes are in the{" "}
        <Link href="/admin/security?view=changes&kind=money" className="text-forest underline underline-offset-4">
          change log
        </Link>
        .
      </p>
      <ResponsiveTable
        caption="Versions of the plate rates, newest first"
        rows={versions}
        rowKey={(v) => String(v.versionNo)}
        columns={[
          {
            key: "no",
            header: "Version",
            primary: true,
            cell: (v) => (
              <span className="inline-flex items-center gap-3">
                <Link href={`/admin/catering/pricing/versions/${v.versionNo}`} className={nameLink}>
                  Version {v.versionNo}
                </Link>
                {v.versionNo === versions[0]?.versionNo ? <Badge variant="forest">In use</Badge> : null}
              </span>
            ),
          },
          { key: "date", header: "Saved on", cell: (v) => formatDate(v.savedAt, "en") },
          { key: "note", header: "Note", cell: (v) => v.note || "None" },
        ]}
      />
    </>
  );
}
