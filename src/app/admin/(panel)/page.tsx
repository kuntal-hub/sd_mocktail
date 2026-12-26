import type { Metadata } from "next";
import Link from "next/link";
import { FigureLabel } from "@/components/admin/figures";
import { ViewTabs } from "@/components/admin/view-tabs";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { addDays, toLocalDate } from "@/core/dates";
import { choosePeriod, type FigureKey, monthOf, periodQuery } from "@/core/finance";
import { formatINR } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { countWaitingQuotes } from "@/modules/assignments/queries";
import { countCases } from "@/modules/bookings/queries";
import { getSetupSteps } from "@/modules/business/setup";
import { countCustomers } from "@/modules/customers/queries";
import { countEnquiries } from "@/modules/enquiries/queries";
import { customersStillPay, openCustomerAccounts } from "@/modules/payments/due";
import { countWaitingPayments } from "@/modules/payments/queries";
import { countExpiringQuotations } from "@/modules/quotations/queries";
import { countRewardsToDecide } from "@/modules/referrals/queries";
import { countNewTastings } from "@/modules/tastings/queries";
import { RevenueChart, StageBars } from "@/modules/reports/components/admin/charts";
import { centralFigures, monthlyFigures } from "@/modules/reports/reports";
import { openVendorAccounts, vendorsStillGet } from "@/modules/vendorPayments/queries";
import { countVendors } from "@/modules/vendors/queries";

export const metadata: Metadata = { title: "Dashboard" };
export const instant = false;

const PRESETS = { month: "This month", last_month: "Last month", year: "This year", all: "All time" } as const;
const TILE = "inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4";

/** ADM-01. Every number is counted now, opens the list behind it, and says what it means. */
export default async function DashboardPage({ searchParams }: PageProps<"/admin">) {
  const owner = await ownerPage();
  const today = toLocalDate();
  const chosen = choosePeriod({ period: (await searchParams).period }, today);
  const thisMonth = monthOf(today);
  const firstMonth = monthOf(addDays(thisMonth.from, -330)).from; // twelve months, this one included
  const [cases, enquiries, quotes, steps, customers, vendors, pendingVendors, money, months, accounts, vendorAccounts, toCheck, expiring, rewards, tastings] = await Promise.all([
    countCases(owner),
    countEnquiries(owner),
    countWaitingQuotes(owner),
    getSetupSteps(owner),
    countCustomers(owner),
    countVendors(owner, "approved"),
    countVendors(owner, "pending"),
    centralFigures(owner, chosen.period),
    monthlyFigures(owner, firstMonth, thisMonth.to),
    openCustomerAccounts(owner, today),
    openVendorAccounts(owner),
    countWaitingPayments(owner),
    countExpiringQuotations(owner),
    countRewardsToDecide(owner),
    countNewTastings(owner),
  ]);
  const open = steps.filter((s) => !s.done);
  const attention = [
    { label: "New enquiries", count: cases.fresh, href: "/admin/enquiries", text: "You have not opened them yet." },
    { label: "Payments to check", count: toCheck, href: "/admin/payments?view=check", text: "Customers say they have paid. Nothing counts until you verify it." },
    { label: "Late payments", count: accounts.filter((a) => a.overdue).length, href: "/admin/payments?view=due", text: "The day to pay by has passed." },
    { label: "Quotations ending soon", count: expiring, href: "/admin/quotations?view=expiring", text: "Their last day is today or in the next two days." },
    { label: "Events in the next 7 days", count: cases.week, href: "/admin/bookings?view=week", text: "Confirmed, today included." },
    { label: "Vendor prices to answer", count: quotes, href: "/admin/assignments?view=answers", text: "Vendors wait for your yes or no." },
    { label: "Vendors to approve", count: pendingVendors, href: "/admin/vendors?status=pending", text: "They registered and wait for your decision." },
    { label: "Food tastings to answer", count: tastings, href: "/admin/bookings/tastings", text: "Customers would like to try the food and wait for your answer." },
    { label: "Rewards to decide", count: rewards, href: "/admin/referrals", text: "A friend they told about you has had their event." },
  ].filter((a) => a.count > 0);
  const query = new URLSearchParams(periodQuery(chosen)).toString();
  const profitLoss = `/admin/profit-loss?${query}`;
  const figures: { figure: FigureKey; amountPaise: number; href: string }[] = [
    { figure: "revenue", amountPaise: money.revenuePaise, href: `/admin/reports/bookings?${query}` },
    { figure: "grossMargin", amountPaise: money.grossMarginPaise, href: profitLoss },
    { figure: "expensesTotal", amountPaise: money.expensesPaise, href: `/admin/expenses?${query}` },
    { figure: "netProfit", amountPaise: money.netProfitPaise, href: profitLoss },
    { figure: "vendorPayments", amountPaise: money.vendorPaymentsPaise, href: "/admin/payments?view=vendors" },
    { figure: "customerOutstanding", amountPaise: customersStillPay(accounts), href: "/admin/payments?view=due" },
    { figure: "vendorOutstanding", amountPaise: vendorsStillGet(vendorAccounts), href: "/admin/commissions" },
  ];
  const counts = [
    { label: "Enquiries", value: enquiries, href: "/admin/enquiries", text: "Every request that was ever sent or written down." },
    { label: "Bookings", value: cases.booked, href: "/admin/bookings?view=booked", text: "Requests whose price the customer accepted, finished and cancelled ones included." },
    { label: "Confirmed", value: cases.upcoming, href: "/admin/bookings?view=upcoming", text: "The advance is there and the event is not over." },
    { label: "Pending", value: cases.advance, href: "/admin/bookings?view=advance", text: "The price is accepted; the advance is not there yet." },
    { label: "Customers", value: customers, href: "/admin/customers", text: "Everyone with a customer record." },
    { label: "Vendors", value: vendors, href: "/admin/vendors?status=approved", text: "Approved, so they can get work from you." },
  ];
  return (
    <>
      <PageHeader title="Dashboard" description="What needs you today, and how the business is doing." />
      {open.length > 0 ? (
        <p className="mb-6 flex flex-wrap items-center gap-x-4 rounded-panel border border-line bg-white px-5 py-3">
          <Link href="/admin/setup" className={TILE}>
            Setup guide
          </Link>
          <span className="text-charcoal-muted">
            {steps.length - open.length} of {steps.length} done. Next: {open[0]!.title}.
          </span>
        </p>
      ) : null}
      <PanelSection title="Needs attention">
        {attention.length > 0 ? (
          <ul className="divide-y divide-line rounded-panel border border-line bg-white">
            {attention.map((a) => (
              <li key={a.label} className="grid grid-cols-[3rem_1fr] items-center gap-x-3 px-4 py-2 sm:px-5">
                <span className="text-h4 font-semibold text-forest">{a.count}</span>
                <span className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
                  <Link href={a.href} prefetch={false} className={TILE}>
                    {a.label}
                  </Link>
                  <span className="text-small text-charcoal-muted max-sm:pb-2">{a.text}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-charcoal-muted">Nothing waits for you right now.</p>
        )}
      </PanelSection>
      <PanelSection title="Money" description="Revenue and profit count an event once it is completed. What is outstanding does not depend on the dates.">
        <ViewTabs
          label="Dates of the figures"
          current={chosen.preset ?? "month"}
          tabs={(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((key) => ({ key, label: PRESETS[key], href: `/admin?period=${key}` }))}
        />
        <dl className="grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
          {figures.map((f) => (
            // Seven figures: the last one takes the free place beside it.
            <div key={f.figure} className="flex flex-col gap-1 bg-white p-4 sm:p-5 sm:last:col-span-2">
              <dt className="text-small text-charcoal-muted">
                <FigureLabel figure={f.figure} />
              </dt>
              <dd>
                <Link
                  href={f.href}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center text-h4 font-semibold wrap-anywhere text-forest underline decoration-line-strong underline-offset-4 hover:decoration-forest"
                >
                  {formatINR(f.amountPaise)}
                </Link>
              </dd>
            </div>
          ))}
        </dl>
      </PanelSection>
      <PanelSection title="Revenue by month" description="Finished events of the last twelve months, by the month of the event.">
        {months.some((m) => m.revenuePaise > 0) ? (
          <RevenueChart points={months} />
        ) : (
          <p className="text-charcoal-muted">No finished event in these twelve months yet. The chart starts with the first booking you complete.</p>
        )}
      </PanelSection>
      <PanelSection title="Bookings by stage" description="Where every request stands today.">
        <StageBars
          stages={[
            { label: "Being quoted", count: cases.open, href: "/admin/bookings?view=open" },
            { label: "Waiting for advance", count: cases.advance, href: "/admin/bookings?view=advance" },
            { label: "Upcoming", count: cases.upcoming, href: "/admin/bookings?view=upcoming" },
            { label: "Completed", count: cases.completed, href: "/admin/bookings?view=completed" },
            { label: "Cancelled", count: cases.closed, href: "/admin/bookings?view=closed" },
          ]}
        />
      </PanelSection>
      <PanelSection title="All time">
        <dl className="grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2 xl:grid-cols-3">
          {counts.map((c) => (
            <div key={c.label} className="flex flex-col bg-white p-4 sm:p-5">
              <dt>
                <Link href={c.href} prefetch={false} className={TILE}>
                  {c.label}
                </Link>
              </dt>
              <dd className="text-h3 font-semibold text-forest">{c.value}</dd>
              <dd className="text-small text-charcoal-muted">{c.text}</dd>
            </div>
          ))}
        </dl>
      </PanelSection>
    </>
  );
}
