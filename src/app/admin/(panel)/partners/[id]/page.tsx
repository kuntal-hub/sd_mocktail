import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { Figures } from "@/components/admin/figures";
import { PanelSection } from "@/components/panel/section";
import { StatusPill } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate, toLocalDate } from "@/core/dates";
import { PARTNER_ENTRY_LABELS, settlementFor } from "@/core/finance";
import { formatINR } from "@/core/money";
import { PAYMENT_METHOD_LABELS } from "@/core/payment-methods";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { LedgerEntryForm, SettleForm, VoidEntry } from "@/modules/partnership/components/admin/ledger-forms";
import { PartnerForm } from "@/modules/partnership/components/admin/partner-form";
import { getPartner, type LedgerItem, listLedger } from "@/modules/partnership/queries";

export const metadata: Metadata = { title: "Partner" };
export const instant = false;

export default async function PartnerPage({ params, searchParams }: PageProps<"/admin/partners/[id]">) {
  const owner = await ownerPage();
  const { id } = await params;
  const page = pageNumber((await searchParams).page);
  const [partner, ledger] = await Promise.all([getPartner(owner, id), listLedger(owner, id, page)]);
  if (!partner) notFound();
  const { totals, name } = partner;
  const settlement = settlementFor(totals.balancePaise);
  const today = toLocalDate();
  const owed = settlement?.direction === "out" ? `The business owes this to ${name}` : `${name} owes this to the business`;
  return (
    <>
      <BackLink href="/admin/partners">Partners</BackLink>
      <PageHeader
        title={name}
        description={`Partner since ${formatDate(partner.joinedOn, "en")}.${partner.active ? "" : " Has left the business."}`}
      />
      <Figures
        className="mb-10"
        items={[
          {
            figure: "partnerBalance",
            amountPaise: totals.balancePaise,
            note: settlement ? owed : "Nothing is owed either way",
          },
          { figure: "contributed", amountPaise: totals.contributedPaise },
          { figure: "paidPersonally", amountPaise: totals.expensesPaidPaise },
          { figure: "profitShare", amountPaise: totals.distributedPaise },
          { figure: "withdrawn", amountPaise: totals.withdrawnPaise },
          { figure: "settled", amountPaise: totals.settledPaise },
        ]}
      />
      <section aria-labelledby="history" className="mb-10">
        <h2 id="history" className="mb-4 font-display text-h4 text-forest">
          History
        </h2>
        <ResponsiveTable
          caption={`Every entry for ${name}, newest first`}
          rows={ledger.items}
          rowKey={(r) => r.id}
          empty={<EmptyState title="Nothing recorded yet" description="What this partner puts in or takes out is listed here." />}
          columns={[
            { key: "type", header: "Entry", primary: true, cell: (r) => <EntryName item={r} /> },
            {
              key: "date",
              header: "Date",
              cell: (r) => <span className="whitespace-nowrap">{formatDate(r.date, "en")}</span>,
            },
            { key: "method", header: "How", cell: (r) => (r.method ? PAYMENT_METHOD_LABELS[r.method] : "Not a payment") },
            {
              key: "amount",
              header: "Amount",
              numeric: true,
              cell: (r) => (
                <span className={r.status === "void" ? "whitespace-nowrap text-charcoal-muted line-through" : "whitespace-nowrap"}>
                  {r.direction === "in" ? "+" : "\u2212"}
                  {formatINR(r.amountPaise)}
                </span>
              ),
            },
            { key: "action", header: "Action", className: "text-right", cell: (r) => <EntryAction item={r} /> },
          ]}
        />
        <Pagination
          className="mt-6"
          page={page}
          totalPages={ledger.totalPages}
          hrefFor={(p) => `/admin/partners/${partner.id}?page=${p}`}
          linkAs={Link}
        />
      </section>
      <PanelSection
        title={partner.active ? "Money in or out" : "Money out"}
        description="Expenses paid personally are not entered here: choose this partner when you add the expense."
      >
        <LedgerEntryForm key={String(partner.active)} partnerId={partner.id} active={partner.active} today={today} />
      </PanelSection>
      {settlement ? (
        <PanelSection title="Settle the balance">
          <SettleForm
            key={totals.balancePaise}
            partnerId={partner.id}
            name={name}
            balancePaise={totals.balancePaise}
            settlePaise={settlement.amountPaise}
            today={today}
          />
        </PanelSection>
      ) : null}
      <PanelSection title="Details">
        <PartnerForm partner={partner} />
      </PanelSection>
    </>
  );
}

function EntryName({ item }: { item: LedgerItem }) {
  const extra = [item.expenseId ? null : item.ref, item.notes].filter(Boolean).join(". ");
  return (
    <span className="flex flex-col gap-1">
      <span className="font-medium">
        {PARTNER_ENTRY_LABELS[item.type]}
        {item.expenseId ? (
          <>
            {" "}
            <Link
              href={`/admin/expenses/${item.expenseId}`}
              className="whitespace-nowrap text-forest underline underline-offset-4"
            >
              {item.ref}
            </Link>
          </>
        ) : null}
      </span>
      {extra ? <span className="text-small font-normal wrap-anywhere text-charcoal-muted">{extra}</span> : null}
      {item.status === "void" ? (
        <span className="text-small font-normal wrap-anywhere text-charcoal-muted">Reason: {item.voidReason}</span>
      ) : null}
    </span>
  );
}

function EntryAction({ item }: { item: LedgerItem }) {
  if (item.status === "void") return <StatusPill tone="danger">Void</StatusPill>;
  if (item.expenseId) return <span className="text-small text-charcoal-muted">On the expense</span>;
  if (item.type === "distribution") return null;
  return (
    <VoidEntry
      id={item.id}
      what={`${PARTNER_ENTRY_LABELS[item.type]} of ${formatINR(item.amountPaise)} on ${formatDate(item.date, "en")}`}
    />
  );
}
