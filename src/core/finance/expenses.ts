import type { LocalDate } from "../dates";
import { type Paise, sum } from "../money";

export const EXPENSE_CATEGORIES = [
  "catering",
  "decoration",
  "lighting",
  "photography",
  "transport",
  "staff",
  "equipment",
  "marketing",
  "operational",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABELS: Readonly<Record<ExpenseCategory, string>> = {
  catering: "Catering",
  decoration: "Decoration",
  lighting: "Lighting",
  photography: "Photography",
  transport: "Transport",
  staff: "Staff",
  equipment: "Equipment",
  marketing: "Marketing",
  operational: "Operational",
  other: "Other",
};

export interface ExpensePayment {
  amountPaise: Paise;
  date: LocalDate;
  /** A partner paid it from their own pocket, so no business money moved (PTR-05). */
  byPartner: boolean;
}

/** An expense counts in full on its own date, paid or not (§16.2); its payments matter for cash flow. */
export interface ExpenseMoney {
  category: ExpenseCategory;
  amountPaise: Paise;
  date: LocalDate;
  status: "active" | "void";
  payments: readonly ExpensePayment[];
}

export type ExpensePaymentStatus = "paid" | "part_paid" | "unpaid";

type Payable = { amountPaise: Paise; payments: readonly { amountPaise: Paise }[] };

export function expensePaid(expense: Pick<Payable, "payments">): Paise {
  return sum(expense.payments.map((p) => p.amountPaise));
}

export function expenseDue(expense: Payable): Paise {
  return sum([expense.amountPaise, -expensePaid(expense)]);
}

export function expensePaymentStatus(expense: Payable): ExpensePaymentStatus {
  const paid = expensePaid(expense);
  return paid === 0 ? "unpaid" : paid < expense.amountPaise ? "part_paid" : "paid";
}

export interface ExpenseSummary {
  count: number;
  totalPaise: Paise;
  paidPaise: Paise;
  duePaise: Paise;
  /** Categories that have expenses, largest first. */
  byCategory: { category: ExpenseCategory; count: number; totalPaise: Paise }[];
  /** Days that have expenses, oldest first (EXP-03). */
  byDate: { date: LocalDate; count: number; totalPaise: Paise }[];
}

/** Totals over a list of expenses. Void ones never count. */
export function summariseExpenses(expenses: readonly ExpenseMoney[]): ExpenseSummary {
  const active = expenses.filter((e) => e.status === "active");
  const totalPaise = sum(active.map((e) => e.amountPaise));
  const paidPaise = sum(active.map(expensePaid));
  return {
    count: active.length,
    totalPaise,
    paidPaise,
    duePaise: sum([totalPaise, -paidPaise]),
    byCategory: groupTotals(active, (e) => e.category)
      .map(({ key: category, ...rest }) => ({ category, ...rest }))
      .sort((a, b) => b.totalPaise - a.totalPaise || order(a.category) - order(b.category)),
    byDate: groupTotals(active, (e) => e.date)
      .map(({ key: date, ...rest }) => ({ date, ...rest }))
      .sort((a, b) => (a.date < b.date ? -1 : 1)),
  };
}

const order = (category: ExpenseCategory) => EXPENSE_CATEGORIES.indexOf(category);

function groupTotals<Key>(expenses: readonly ExpenseMoney[], keyOf: (e: ExpenseMoney) => Key) {
  const groups = new Map<Key, Paise[]>();
  for (const expense of expenses) {
    const key = keyOf(expense);
    const group = groups.get(key);
    if (group) group.push(expense.amountPaise);
    else groups.set(key, [expense.amountPaise]);
  }
  return [...groups].map(([key, list]) => ({ key, count: list.length, totalPaise: sum(list) }));
}
