import type { Metadata } from "next";
import Link from "next/link";
import { FigureLabel, Figures } from "@/components/admin/figures";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate, toLocalDate } from "@/core/dates";
import { agreementOn } from "@/core/finance";
import { formatBp, formatINR } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { DistributionCard, DistributionForm } from "@/modules/partnership/components/admin/distributions";
import { listAgreements, listDistributions, listPartners, profitNotSharedOut } from "@/modules/partnership/queries";

export const metadata: Metadata = { title: "Partners" };
export const instant = false;

const PATH = "/admin/partners";

export default async function PartnersPage() {
  const owner = await ownerPage();
  const [partners, agreements, distributions, left] = await Promise.all([
    listPartners(owner),
    listAgreements(owner),
    listDistributions(owner),
    profitNotSharedOut(owner),
  ]);
  const current = agreementOn(
    agreements.filter((a) => a.status === "active"),
    toLocalDate(),
  );
  return (
    <>
      <PageHeader
        title="Partners"
        description="Money between the business and its partners. It is kept apart from revenue and expenses, so it never changes the profit."
        actions={
          <>
            {partners.length > 0 ? (
              <Button asChild variant="secondary">
                <a href="/api/export/partner-ledger" download>
                  Export CSV
                </a>
              </Button>
            ) : null}
            <Button asChild>
              <Link href={`${PATH}/new`}>Add partner</Link>
            </Button>
          </>
        }
      />
      <ResponsiveTable
        className="mb-10"
        caption="Partners and their balances"
        rows={partners}
        rowKey={(p) => p.id}
        empty={
          <EmptyState
            className="mb-10"
            title="No partners yet"
            description="Add each partner first. Then you can record what they put in and take out."
          />
        }
        columns={[
          {
            key: "name",
            header: "Partner",
            primary: true,
            cell: (p) => (
              <Link href={`${PATH}/${p.id}`} className="inline-flex min-h-11 flex-col justify-center text-forest">
                <span className="font-medium wrap-anywhere underline underline-offset-4">{p.name}</span>
                {p.active ? null : <span className="text-small font-normal text-charcoal-muted">Has left</span>}
              </Link>
            ),
          },
          {
            key: "in",
            header: <FigureLabel figure="contributed" />,
            numeric: true,
            cell: (p) => formatINR(p.totals.contributedPaise),
          },
          {
            key: "personal",
            header: <FigureLabel figure="paidPersonally" />,
            numeric: true,
            cell: (p) => formatINR(p.totals.expensesPaidPaise),
          },
          {
            key: "profit",
            header: <FigureLabel figure="profitShare" />,
            numeric: true,
            cell: (p) => formatINR(p.totals.distributedPaise),
          },
          {
            key: "out",
            header: <FigureLabel figure="withdrawn" />,
            numeric: true,
            cell: (p) => formatINR(p.totals.withdrawnPaise),
          },
          {
            key: "settled",
            header: <FigureLabel figure="settled" />,
            numeric: true,
            cell: (p) => formatINR(p.totals.settledPaise),
          },
          {
            key: "balance",
            header: <FigureLabel figure="partnerBalance" />,
            numeric: true,
            cell: (p) => <span className="font-semibold">{formatINR(p.totals.balancePaise)}</span>,
          },
        ]}
      />
      <PanelSection
        title="Profit shares"
        description="How profit is divided. Every agreement has a first day, so old periods keep their own shares."
      >
        <div className="flex flex-col items-start gap-4">
          {current ? (
            <div className="w-full rounded-panel border border-line bg-white p-4">
              <p className="mb-2 text-small text-charcoal-muted">In force since {formatDate(current.effectiveFrom, "en")}</p>
              <ul className="flex flex-col gap-1.5">
                {current.shares.map((s) => (
                  <li key={s.partnerId} className="flex justify-between gap-4">
                    <span className="wrap-anywhere">{s.name}</span>
                    <span className="font-medium tabular-nums">{formatBp(s.percentBp)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-charcoal-muted">No agreement is in force today.</p>
          )}
          {partners.length > 0 ? (
            <Button asChild variant="secondary">
              <Link href={`${PATH}/shares`}>{agreements.length > 0 ? "See or change the shares" : "Add an agreement"}</Link>
            </Button>
          ) : null}
        </div>
      </PanelSection>
      <div id="sharing" className="scroll-mt-24">
        <PanelSection title="Sharing out profit" description="First the shares are worked out. Partners are credited only after your yes. The net profit never changes.">
          <div className="flex flex-col gap-6">
            <Figures items={[{ figure: "undistributedProfit", amountPaise: left }]} />
            {distributions.map((d) => (
              <DistributionCard key={`${d.id}${d.status}`} item={d} />
            ))}
            {agreements.some((a) => a.status === "active") ? (
              <div className="rounded-panel border border-line bg-white p-4">
                <DistributionForm />
              </div>
            ) : (
              <p className="text-charcoal-muted">Add a share agreement first. It says how profit is divided.</p>
            )}
          </div>
        </PanelSection>
      </div>
    </>
  );
}
