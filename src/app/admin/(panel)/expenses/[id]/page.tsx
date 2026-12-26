import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/admin/back-link";
import { Facts } from "@/components/admin/facts";
import { Figures } from "@/components/admin/figures";
import { FormMessage } from "@/components/forms/form-message";
import { PanelSection } from "@/components/panel/section";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate, formatDateTime, toLocalDate } from "@/core/dates";
import { EXPENSE_CATEGORY_LABELS } from "@/core/finance";
import { formatINR } from "@/core/money";
import { PAYMENT_METHOD_LABELS } from "@/core/payment-methods";
import { ownerPage } from "@/lib/auth/page-guards";
import { AddPaymentForm } from "@/modules/expenses/components/admin/add-payment-form";
import { AddBill } from "@/modules/expenses/components/admin/bill-upload";
import { ExpenseStatusPill } from "@/modules/expenses/components/admin/expense-status";
import { VoidExpense } from "@/modules/expenses/components/admin/void-expense";
import { getExpense } from "@/modules/expenses/queries";
import { activePartners } from "@/modules/partnership/queries";

export const metadata: Metadata = { title: "Expense" };
export const instant = false;

export default async function ExpensePage({ params, searchParams }: PageProps<"/admin/expenses/[id]">) {
  const owner = await ownerPage();
  const expense = await getExpense(owner, (await params).id);
  if (!expense) notFound();
  const isVoid = expense.status === "void";
  const canPay = !isVoid && expense.duePaise > 0;
  const partners = canPay ? await activePartners(owner) : [];
  const billFailed = (await searchParams).bill === "failed" && !expense.bill && !isVoid;
  return (
    <>
      <BackLink href="/admin/expenses">Expenses</BackLink>
      <PageHeader
        title={expense.description}
        description={`${expense.number}, saved on ${formatDateTime(expense.createdAt, "en")}.`}
      />
      {isVoid ? (
        <div className="mb-8 rounded-panel border border-danger/30 bg-danger-bg p-4">
          <p className="font-medium text-danger">
            This expense is void{expense.voidedAt ? ` since ${formatDate(expense.voidedAt, "en")}` : ""}. It counts in no total.
          </p>
          <p className="wrap-anywhere">Reason: {expense.voidReason}</p>
        </div>
      ) : null}
      {billFailed ? (
        <FormMessage className="mb-8">The expense is saved, but its bill could not be attached. Upload the bill again below.</FormMessage>
      ) : null}
      <PanelSection title="Expense">
        <div className="flex flex-col gap-4">
          <ExpenseStatusPill status={expense.status} paymentStatus={expense.paymentStatus} />
          <Facts
            items={[
              { label: "Whole amount", value: <span className="font-semibold tabular-nums">{formatINR(expense.amountPaise)}</span> },
              { label: "Date", value: formatDate(expense.date, "en") },
              { label: "Category", value: EXPENSE_CATEGORY_LABELS[expense.category] },
              ...(expense.booking
                ? [
                    {
                      label: "Booking",
                      value: (
                        <Link href={`/admin/bookings/${expense.booking.id}`} className="inline-flex min-h-11 items-center text-forest underline underline-offset-4">
                          {expense.booking.number}
                        </Link>
                      ),
                    },
                  ]
                : []),
              ...(expense.notes ? [{ label: "Notes", value: expense.notes }] : []),
            ]}
          />
        </div>
      </PanelSection>
      <PanelSection title="Payments" description="Add each payment on the day it was made.">
        <div className="flex flex-col gap-6">
          <Figures
            items={[
              { figure: "expensesPaid", amountPaise: expense.paidPaise },
              { figure: "expensesDue", amountPaise: expense.duePaise },
            ]}
          />
          {expense.payments.length > 0 ? (
            <ul className="divide-y divide-line rounded-panel border border-line bg-white">
              {expense.payments.map((p, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-x-4 px-4 py-3">
                  <span>
                    {formatDate(p.date, "en")}, {PAYMENT_METHOD_LABELS[p.method]}
                    {p.partner ? (
                      <span className="block text-small text-charcoal-muted">
                        Paid personally by{" "}
                        <Link href={`/admin/partners/${p.partner.id}`} className="text-forest underline underline-offset-4">
                          {p.partner.name}
                        </Link>
                      </span>
                    ) : null}
                  </span>
                  <span className="font-medium tabular-nums">{formatINR(p.amountPaise)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {canPay ? (
            <AddPaymentForm
              id={expense.id}
              version={expense.version}
              duePaise={expense.duePaise}
              partners={partners}
              today={toLocalDate()}
            />
          ) : null}
        </div>
      </PanelSection>
      <PanelSection title="Bill" description="Private. Only you can open it.">
        {expense.bill?.name ? (
          <a
            href={`/api/files/${expense.bill.id}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open the bill: ${expense.bill.name} (opens in a new tab)`}
            className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4"
          >
            {expense.bill.name}
          </a>
        ) : expense.bill ? (
          <p className="text-charcoal-muted">The file is missing.</p>
        ) : isVoid ? (
          <p className="text-charcoal-muted">No bill was added.</p>
        ) : (
          <AddBill expenseId={expense.id} />
        )}
      </PanelSection>
      {isVoid ? null : (
        <PanelSection title="Made a mistake?" description="Void this expense and enter it again. Nothing is ever deleted.">
          <VoidExpense
            id={expense.id}
            number={expense.number}
            partners={[...new Set(expense.payments.flatMap((p) => p.partner?.name ?? []))]}
          />
        </PanelSection>
      )}
    </>
  );
}
