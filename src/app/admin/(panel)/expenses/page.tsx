import { ChevronDownIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Figures } from "@/components/admin/figures";
import { oneParam } from "@/components/admin/list-search";
import { PeriodFilter } from "@/components/admin/period-filter";
import { ViewTabs } from "@/components/admin/view-tabs";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { EmptyState } from "@/components/ui/states";
import { formatDate, toLocalDate } from "@/core/dates";
import { choosePeriod, EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from "@/core/finance";
import { formatINR } from "@/core/money";
import { ownerPage } from "@/lib/auth/page-guards";
import { pageNumber } from "@/lib/page-number";
import { ExpenseStatusPill } from "@/modules/expenses/components/admin/expense-status";
import { expenseSummary, listExpenses } from "@/modules/expenses/queries";
import { expenseCategoryParam } from "@/modules/expenses/schema";

export const metadata: Metadata = { title: "Expenses" };
export const instant = false;

const PATH = "/admin/expenses";

export default async function ExpensesPage({ searchParams }: PageProps<"/admin/expenses">) {
  const owner = await ownerPage();
  const query = await searchParams;
  const { preset, period } = choosePeriod(query, toLocalDate());
  const category = expenseCategoryParam.parse(oneParam(query.category) || null);
  const status = query.view === "void" ? "void" : "active";
  const page = pageNumber(query.page);
  const filter = { ...period, category };
  const [summary, { items, totalPages }] = await Promise.all([
    expenseSummary(owner, filter),
    listExpenses(owner, { filter, status, page }),
  ]);
  const chosen = {
    ...(preset ? { period: preset } : { from: period.from ?? "", to: period.to ?? "" }),
    ...(category ? { category } : {}),
  };
  const href = (extra: Record<string, string> = {}, path = PATH) => `${path}?${new URLSearchParams({ ...chosen, ...extra })}`;
  return (
    <>
      <PageHeader
        title="Expenses"
        description="What the business spends. What you pay to vendors for a booking is not an expense, so do not enter it here."
        actions={
          <>
            <Button asChild variant="secondary">
              <a href={href({}, "/api/export/expenses")} download>
                Export CSV
              </a>
            </Button>
            <Button asChild>
              <Link href={`${PATH}/new`}>Add expense</Link>
            </Button>
          </>
        }
      />
      {/* The key starts the choices afresh when the address changes. */}
      <PeriodFilter
        key={href()}
        path={PATH}
        preset={preset}
        period={period}
        choice={{
          name: "category",
          label: "Category",
          all: "All categories",
          value: category ?? "",
          options: EXPENSE_CATEGORIES.map((c) => ({ value: c, label: EXPENSE_CATEGORY_LABELS[c] })),
        }}
      />
      <Figures
        className="mb-6"
        items={[
          { figure: "expensesTotal", amountPaise: summary.totalPaise, note: `${summary.count} ${summary.count === 1 ? "expense" : "expenses"}` },
          { figure: "expensesPaid", amountPaise: summary.paidPaise },
          { figure: "expensesDue", amountPaise: summary.duePaise },
        ]}
      />
      {summary.count > 0 ? (
        <div className="mb-8 grid items-start gap-4 lg:grid-cols-2">
          <Totals title="By category" rows={summary.byCategory.map((r) => ({ ...r, name: EXPENSE_CATEGORY_LABELS[r.category] }))} />
          <Totals title="By date" rows={summary.byDate.map((r) => ({ ...r, name: formatDate(r.date, "en") }))} />
        </div>
      ) : null}
      <ViewTabs
        label="Expense lists"
        current={status}
        tabs={[
          { key: "active", label: "Expenses", href: href() },
          { key: "void", label: "Void", href: href({ view: "void" }) },
        ]}
      />
      <ResponsiveTable
        caption={status === "void" ? "Void expenses, newest first" : "Expenses, newest first"}
        rows={items}
        rowKey={(r) => r.id}
        empty={
          <EmptyState
            title={status === "void" ? "No void expenses in this period" : "No expenses in this period"}
            description={status === "void" ? undefined : "Choose other dates above, or add an expense."}
          />
        }
        columns={[
          {
            key: "description",
            header: "Expense",
            primary: true,
            cell: (r) => (
              <Link href={`${PATH}/${r.id}`} className="inline-flex min-h-11 flex-col justify-center text-forest">
                <span className="font-medium wrap-anywhere underline underline-offset-4">{r.description}</span>
                <span className="text-small font-normal text-charcoal-muted">{r.number}</span>
              </Link>
            ),
          },
          { key: "date", header: "Date", cell: (r) => <span className="whitespace-nowrap">{formatDate(r.date, "en")}</span> },
          { key: "category", header: "Category", cell: (r) => EXPENSE_CATEGORY_LABELS[r.category] },
          { key: "amount", header: "Amount", numeric: true, cell: (r) => formatINR(r.amountPaise) },
          {
            key: "status",
            header: "Payment",
            cell: (r) => (
              <span className="inline-flex flex-col gap-1 max-md:items-end">
                <ExpenseStatusPill status={r.status} paymentStatus={r.paymentStatus} />
                {r.status === "active" && r.paymentStatus === "part_paid" ? (
                  <span className="text-small text-charcoal-muted tabular-nums">{formatINR(r.duePaise)} to pay</span>
                ) : null}
              </span>
            ),
          },
        ]}
      />
      <Pagination
        className="mt-6"
        page={page}
        totalPages={totalPages}
        hrefFor={(p) => href({ ...(status === "void" ? { view: "void" } : {}), page: String(p) })}
        linkAs={Link}
      />
    </>
  );
}

/** Closed at first, so the list itself stays near the top on a phone. */
function Totals({ title, rows }: { title: string; rows: { name: string; count: number; totalPaise: number }[] }) {
  return (
    <details className="group rounded-panel border border-line bg-white">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-4 px-4 font-medium text-forest">
        {title}
        <ChevronDownIcon className="size-5 shrink-0 text-charcoal-muted group-open:rotate-180" aria-hidden="true" />
      </summary>
      <ul className="divide-y divide-line border-t border-line px-4">
        {rows.map((r) => (
          <li key={r.name} className="flex justify-between gap-4 py-2.5">
            <span>
              {r.name} <span className="text-small text-charcoal-muted">({r.count})</span>
            </span>
            <span className="tabular-nums">{formatINR(r.totalPaise)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
