import { Types } from "mongoose";
import { limits } from "@/config/limits";
import type { LocalDate } from "@/core/dates";
import {
  type ExpenseCategory,
  expenseDue,
  type ExpenseMoney,
  expensePaid,
  type ExpensePaymentStatus,
  expensePaymentStatus,
  type ExpenseSummary,
  type Period,
  summariseExpenses,
} from "@/core/finance";
import type { Paise } from "@/core/money";
import type { PaymentMethod } from "@/core/payment-methods";
import { objectIdString } from "@/core/validation";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { bookingNumbers } from "@/modules/bookings/queries";
import { mediaNames } from "@/modules/media/queries";
import { partnerNames } from "@/modules/partnership/queries";
import { Expense, type ExpenseDoc } from "./model";
import type { ExpenseFilter } from "./schema";

/** Owner only: expenses are never shown to customers, vendors or visitors (SEC-03). */

const between = ({ from, to }: Period) =>
  from || to ? { date: { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) } } : {};

const matching = (filter: ExpenseFilter) => ({
  ...between(filter),
  ...(filter.category ? { category: filter.category } : {}),
});

const toMoney = (row: ExpenseDoc): ExpenseMoney => ({
  category: row.category,
  amountPaise: row.amountPaise,
  date: row.date,
  status: row.status,
  payments: row.payments.map((p) => ({ amountPaise: p.amountPaise, date: p.date, byPartner: Boolean(p.partnerId) })),
});

/** Active expenses dated in a period, for reports. */
export async function expenseMoney(ctx: BusinessContext, period: Period): Promise<(ExpenseMoney & { bookingId: string | null })[]> {
  await connectDb();
  const rows = await scoped(Expense, ctx).find({ ...between(period), status: "active" });
  return rows.map((row) => ({ ...toMoney(row), bookingId: row.bookingId?.toHexString() ?? null }));
}

export async function expenseSummary(ctx: BusinessContext, filter: ExpenseFilter): Promise<ExpenseSummary> {
  await connectDb();
  const rows = await scoped(Expense, ctx).find({ ...matching(filter), status: "active" });
  return summariseExpenses(rows.map(toMoney));
}

export interface ExpenseListItem {
  id: string;
  number: string;
  category: ExpenseCategory;
  description: string;
  amountPaise: Paise;
  duePaise: Paise;
  date: LocalDate;
  paymentStatus: ExpensePaymentStatus;
  status: "active" | "void";
}

const toListItem = (row: ExpenseDoc): ExpenseListItem => ({
  id: row._id.toHexString(),
  number: row.number,
  category: row.category,
  description: row.description,
  amountPaise: row.amountPaise,
  duePaise: expenseDue(row),
  date: row.date,
  paymentStatus: expensePaymentStatus(row),
  status: row.status,
});

export async function listExpenses(
  ctx: BusinessContext,
  { filter, status, page }: { filter: ExpenseFilter; status: "active" | "void"; page: number },
): Promise<{ items: ExpenseListItem[]; totalPages: number }> {
  await connectDb();
  const size = limits.pagination.defaultPageSize;
  const where = { ...matching(filter), status };
  const expenses = scoped(Expense, ctx);
  const [rows, total] = await Promise.all([
    expenses.find(where).sort({ date: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    expenses.countDocuments(where),
  ]);
  return { items: rows.map(toListItem), totalPages: Math.max(1, Math.ceil(total / size)) };
}

export interface ExpensePaymentItem {
  amountPaise: Paise;
  date: LocalDate;
  method: PaymentMethod;
  /** The partner who paid it from their own pocket. */
  partner: { id: string; name: string } | null;
}

export interface ExpenseRecord extends ExpenseListItem {
  notes: string | null;
  payments: ExpensePaymentItem[];
  paidPaise: Paise;
  /** `name` is null when the stored file is gone. */
  bill: { id: string; name: string | null } | null;
  /** the booking it was for */
  booking: { id: string; number: string } | null;
  voidReason: string | null;
  voidedAt: Date | null;
  createdAt: Date;
  version: number;
}

async function toRecords(ctx: BusinessContext, rows: ExpenseDoc[]): Promise<ExpenseRecord[]> {
  const [partners, bills, bookings] = await Promise.all([
    partnerNames(ctx, rows.flatMap((r) => r.payments.flatMap((p) => p.partnerId ?? []))),
    mediaNames(ctx, rows.flatMap((r) => r.billAssetId ?? [])),
    bookingNumbers(ctx, rows.flatMap((r) => r.bookingId ?? [])),
  ]);
  return rows.map((row) => ({
    ...toListItem(row),
    notes: row.notes ?? null,
    payments: row.payments.map((p) => {
      const id = p.partnerId?.toHexString();
      return {
        amountPaise: p.amountPaise,
        date: p.date,
        method: p.method,
        partner: id ? { id, name: partners.get(id) ?? "" } : null,
      };
    }),
    paidPaise: expensePaid(row),
    bill: row.billAssetId
      ? { id: row.billAssetId.toHexString(), name: bills.get(row.billAssetId.toHexString())?.name ?? null }
      : null,
    booking: row.bookingId ? { id: row.bookingId.toHexString(), number: bookings.get(row.bookingId.toHexString()) ?? "" } : null,
    voidReason: row.voidReason ?? null,
    voidedAt: row.voidedAt ?? null,
    createdAt: row.createdAt,
    version: row.version,
  }));
}

export async function getExpense(ctx: BusinessContext, id: string): Promise<ExpenseRecord | null> {
  if (!objectIdString.safeParse(id).success) return null;
  await connectDb();
  const row = await scoped(Expense, ctx).findById(id);
  return row ? (await toRecords(ctx, [row]))[0]! : null;
}

/** Everything the filter matches, oldest first, void ones included and marked. For the export. */
export async function allExpenses(ctx: BusinessContext, filter: ExpenseFilter): Promise<ExpenseRecord[]> {
  await connectDb();
  return toRecords(ctx, await scoped(Expense, ctx).find(matching(filter)).sort({ date: 1, _id: 1 }));
}

/** What was spent on one booking, for its page. */
export async function listBookingExpenses(ctx: BusinessContext, bookingId: string): Promise<ExpenseListItem[]> {
  await connectDb();
  return (await scoped(Expense, ctx).find({ bookingId: new Types.ObjectId(bookingId), status: "active" }).sort({ date: 1, _id: 1 })).map(toListItem);
}
