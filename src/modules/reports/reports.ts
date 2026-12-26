import type { LocalDate } from "@/core/dates";
import {
  bookingFigures,
  type BookingMoney,
  type CashFlow,
  cashFlow,
  countsInPeriod,
  EXPENSE_CATEGORY_LABELS,
  type ExpenseMoney,
  feesTotal,
  isCancelled,
  monthOf,
  monthsBetween,
  type Period,
  type PeriodFigures,
  periodFigures,
  type ProfitView,
  revenueByService,
  summariseExpenses,
} from "@/core/finance";
import { sum } from "@/core/money";
import { BOOKING_STATUS_LABELS } from "@/core/workflow";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { BookingSnapshot, type BookingSnapshotDoc } from "@/modules/bookings/model";
import { customerNames } from "@/modules/bookings/queries";
import { paidCommissions } from "@/modules/commissions/queries";
import { expenseMoney } from "@/modules/expenses/queries";
import { partnerMoney } from "@/modules/partnership/queries";
import { paymentsIn } from "@/modules/payments/queries";
import type { LineGroup, QuotationDocument } from "@/modules/quotations/document";
import { vendorPaymentsIn } from "@/modules/vendorPayments/queries";
import { findReport, type Report, type ReportColumn, type ReportKey, type ReportRow } from "./kinds";
import { bookingsIn, type MoneyOfBooking } from "./queries";

/** What all profit reports of one period start from: read once, so they cannot disagree. */
interface Accounts {
  period: Period;
  view: ProfitView;
  bookings: MoneyOfBooking[];
  money: BookingMoney[];
  expenses: (ExpenseMoney & { bookingId: string | null })[];
  totals: PeriodFigures;
}

async function loadAccounts(ctx: BusinessContext, period: Period, view: ProfitView): Promise<Accounts> {
  const [all, expenses] = await Promise.all([bookingsIn(ctx, period), expenseMoney(ctx, period)]);
  const bookings = all.filter((b) => countsInPeriod(b.money, period, view));
  const money = bookings.map((b) => b.money);
  return { period, view, bookings, money, expenses, totals: periodFigures(money, expenses, period, view) };
}

const money = (label: string): ReportColumn => ({ label, kind: "money" });
const PROFIT_COLUMNS = [money("Revenue"), money("Vendor cost"), money("Commissions"), money("Expenses"), money("Net profit")];

type ProfitCells = Pick<PeriodFigures, "revenuePaise" | "vendorCostPaise" | "commissionsPayablePaise" | "commissionsReceivablePaise" | "expensesPaise" | "netProfitPaise">;
/** Commissions as one cost: paid less received. */
const profitCells = (f: ProfitCells): number[] => [f.revenuePaise, f.vendorCostPaise, sum([f.commissionsPayablePaise, -f.commissionsReceivablePaise]), f.expensesPaise, f.netProfitPaise];

type Body = Pick<Report, "columns" | "rows" | "total"> & { note?: string | null };

function costNote({ totals: { vendorsWithoutCost: n } }: Accounts): string | null {
  if (n === 0) return null;
  return `${n === 1 ? "One vendor has" : `${n} vendors have`} no agreed cost yet, so the real profit is lower than shown.`;
}

function profitLoss({ totals: t, expenses }: Accounts): Body {
  const rows: ReportRow[] = [
    { id: "gross", cells: ["Gross price, with cancellation charges", t.grossPaise] },
    { id: "discount", cells: ["Less discounts", -t.discountPaise || 0] },
    { id: "reduction", cells: ["Less price reductions", -t.priceReductionPaise || 0] },
    ...(t.taxPaise === 0 ? [] : [{ id: "tax", cells: ["Less tax", -t.taxPaise] }]),
    { id: "revenue", cells: ["Revenue", t.revenuePaise], strong: true },
    { id: "vendors", cells: ["Less vendor cost", -t.vendorCostPaise || 0] },
    { id: "margin", cells: ["Gross margin", t.grossMarginPaise], strong: true },
    { id: "payable", cells: ["Less commissions you pay", -t.commissionsPayablePaise || 0] },
    { id: "receivable", cells: ["Plus commissions you receive", t.commissionsReceivablePaise] },
    ...summariseExpenses(expenses).byCategory.map((c) => ({ id: c.category, cells: [`Less expenses: ${EXPENSE_CATEGORY_LABELS[c.category].toLowerCase()}`, -c.totalPaise || 0] })),
  ];
  return { columns: [{ label: "Item", kind: "text" }, money("Amount")], rows, total: ["Net profit", t.netProfitPaise] };
}

/** One row for each part of the period, each worked out as if it were a period of its own. */
function byPeriod(a: Accounts, parts: { id: string; from: LocalDate; to: LocalDate }[], first: ReportColumn): Body {
  const rows = parts.map(({ id, from, to }): ReportRow => {
    const f = periodFigures(a.money, a.expenses, { from, to }, a.view);
    return { id, cells: [from, f.bookings, ...profitCells(f)] };
  });
  return { columns: [first, { label: "Bookings", kind: "count" }, ...PROFIT_COLUMNS], rows, total: ["Total", a.totals.bookings, ...profitCells(a.totals)] };
}

const daysOf = (a: Accounts): LocalDate[] => [...new Set([...a.money.map((b) => b.eventDate), ...a.expenses.map((e) => e.date)])].sort();

function daily(a: Accounts): Body {
  return byPeriod(a, daysOf(a).map((day) => ({ id: day, from: day, to: day })), { label: "Date", kind: "date" });
}

function monthly(a: Accounts): Body {
  const days = daysOf(a);
  const from = a.period.from ?? days[0];
  const to = a.period.to ?? days.at(-1);
  const months = from && to && days.length > 0 ? monthsBetween(from, to) : [];
  return byPeriod(a, months.map((month) => ({ id: month.slice(0, 7), ...monthOf(month) })), { label: "Month", kind: "month" });
}

async function byBooking(ctx: BusinessContext, a: Accounts): Promise<Body> {
  const names = await customerNames(ctx, a.bookings.map((b) => b.booking.customerId));
  const spentOn = (id: string) => sum(a.expenses.filter((e) => e.bookingId === id).map((e) => e.amountPaise));
  const rows = a.bookings.map(({ booking, money: m }): ReportRow => {
    const id = booking._id.toHexString();
    // An expense counts on its own day, so only those of this period belong to this report.
    const f = bookingFigures({ ...m, expensesPaise: spentOn(id) });
    return {
      id,
      href: `/admin/bookings/${id}`,
      cells: [booking.bookingNumber ?? booking.enquiryNumber, names.get(booking.customerId.toHexString()) ?? "", m.eventDate, BOOKING_STATUS_LABELS[booking.status], ...profitCells(f)],
    };
  });
  const listed = new Set(rows.map((r) => r.id));
  const others = sum(a.expenses.filter((e) => !e.bookingId || !listed.has(e.bookingId)).map((e) => e.amountPaise));
  if (others > 0) rows.push({ id: "other", cells: ["Expenses of no booking above", "", null, "", 0, 0, 0, others, -others] });
  return {
    columns: [{ label: "Booking", kind: "text" }, { label: "Customer", kind: "text" }, { label: "Event", kind: "date" }, { label: "Status", kind: "text" }, ...PROFIT_COLUMNS],
    rows,
    total: ["Total", "", null, "", ...profitCells(a.totals)],
  };
}

const SERVICE_OF: Partial<Record<LineGroup, string>> = {
  package: "Packages",
  food: "Catering",
  serving: "Catering",
  catering: "Catering",
  decoration: "Decoration",
  photography: "Photography",
  addon: "Add-ons",
  transport: "Transport",
};
const NO_SERVICE: ReadonlySet<LineGroup> = new Set(["discount", "tax", "rounding"]);

async function byService(ctx: BusinessContext, a: Accounts): Promise<Body> {
  const ids = a.bookings.flatMap((b) => b.booking.currentSnapshotId ?? []);
  const snapshots = (await scoped(BookingSnapshot, ctx).find({ _id: { $in: ids } })) as unknown as BookingSnapshotDoc[];
  const linesOf = new Map(snapshots.map((s) => [s._id.toHexString(), (s.document as QuotationDocument).lines]));
  const services = revenueByService(
    a.bookings.map(({ booking, money: m }) => {
      const cancelled = isCancelled(m.status);
      const lines = cancelled ? [] : (linesOf.get(booking.currentSnapshotId?.toHexString() ?? "") ?? []);
      return {
        revenuePaise: bookingFigures(m).revenuePaise,
        lines: [
          ...lines.filter((l) => !NO_SERVICE.has(l.group) && l.amountPaise > 0).map((l) => ({ key: SERVICE_OF[l.group] ?? l.label.en, amountPaise: l.amountPaise })),
          ...(cancelled || feesTotal(booking.fees) === 0 ? [] : [{ key: "Food tasting", amountPaise: feesTotal(booking.fees) }]),
        ],
        fallback: cancelled ? "Cancellation charges" : "Not divided",
      };
    }),
  );
  return {
    columns: [{ label: "Service", kind: "text" }, { label: "Bookings", kind: "count" }, money("Revenue")],
    rows: services.map((s) => ({ id: s.key, cells: [s.key, s.bookings, s.revenuePaise] })),
    total: ["Total", a.totals.bookings, a.totals.revenuePaise],
  };
}

/** Money that moved in the period (§16.2). It has no projection: what has not happened did not move. */
export async function cashFlowFor(ctx: BusinessContext, period: Period): Promise<CashFlow> {
  const [payments, vendorPayments, expenses, commissions, partners] = await Promise.all([
    paymentsIn(ctx, period),
    vendorPaymentsIn(ctx, period),
    // An expense can be paid in another month than its own, so all of them are looked at.
    expenseMoney(ctx, { from: null, to: null }),
    paidCommissions(ctx, period),
    partnerMoney(ctx),
  ]);
  return cashFlow({ payments, vendorPayments, expenses, commissions, partners }, period);
}

function cash(c: CashFlow): Body {
  return {
    columns: [{ label: "Item", kind: "text" }, money("Amount")],
    rows: [
      { id: "customers", cells: ["From customers", c.customersInPaise] },
      { id: "refunds", cells: ["Back to customers", -c.refundsOutPaise || 0] },
      { id: "vendors", cells: ["To vendors, less what they gave back", -c.vendorsOutPaise || 0] },
      { id: "expenses", cells: ["Expenses the business paid", -c.expensesOutPaise || 0] },
      { id: "commissions-in", cells: ["Commissions received", c.commissionsInPaise] },
      { id: "commissions-out", cells: ["Commissions paid", -c.commissionsOutPaise || 0] },
      { id: "business", cells: ["From running the business", c.businessNetPaise], strong: true },
      { id: "partners-in", cells: ["From partners", c.partnersInPaise] },
      { id: "partners-out", cells: ["To partners", -c.partnersOutPaise || 0] },
    ],
    total: ["Change of cash", c.netPaise],
  };
}

export async function buildReport(ctx: BusinessContext, key: ReportKey, period: Period, view: ProfitView): Promise<Report> {
  const { title, text } = findReport(key)!;
  const body = async (): Promise<Body> => {
    if (key === "cash-flow") return cash(await cashFlowFor(ctx, period));
    const accounts = await loadAccounts(ctx, period, view);
    if (key === "services") return byService(ctx, accounts); // revenue only, so no cost can be missing
    const table = {
      "profit-loss": () => profitLoss(accounts),
      monthly: () => monthly(accounts),
      daily: () => daily(accounts),
      bookings: () => byBooking(ctx, accounts),
    }[key];
    return { ...(await table()), note: costNote(accounts) };
  };
  return { key, title, text, note: null, ...(await body()) };
}

/** The main figures of FIN-01 for these days, for the dashboard and Profit & Loss. */
export async function centralFigures(ctx: BusinessContext, period: Period, view: ProfitView = "actual"): Promise<PeriodFigures & { vendorPaymentsPaise: number }> {
  const [{ totals }, paid] = await Promise.all([loadAccounts(ctx, period, view), vendorPaymentsIn(ctx, period)]);
  const { vendorsOutPaise } = cashFlow({ payments: [], vendorPayments: paid, expenses: [], commissions: [], partners: [] }, period);
  return { ...totals, vendorPaymentsPaise: vendorsOutPaise };
}

export interface MonthPoint {
  /** first day of the month */
  month: LocalDate;
  revenuePaise: number;
  netProfitPaise: number;
}

/** Revenue and profit of these months, for the chart of the dashboard. The same figures as the monthly report. */
export async function monthlyFigures(ctx: BusinessContext, from: LocalDate, to: LocalDate): Promise<MonthPoint[]> {
  const a = await loadAccounts(ctx, { from, to }, "actual");
  return monthsBetween(from, to).map((month) => {
    const f = periodFigures(a.money, a.expenses, monthOf(month));
    return { month, revenuePaise: f.revenuePaise, netProfitPaise: f.netProfitPaise };
  });
}
