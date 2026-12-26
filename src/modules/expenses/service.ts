import { Types } from "mongoose";
import { AppError, conflict, notFound } from "@/core/errors";
import { type ExpenseCategory, expenseDue } from "@/core/finance";
import type { ServiceKey } from "@/core/service-types";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { cleanText } from "@/lib/sanitize";
import { VendorAssignment } from "@/modules/assignments/model";
import { Booking } from "@/modules/bookings/model";
import { finishUpload, type MediaOwner, removeAsset } from "@/modules/media/service";
import { creditExpensePayment, refuseFutureDate, voidExpenseCredits } from "@/modules/partnership/service";
import { issueNumber, recordAudit, runIdempotent } from "@/modules/system/service";
import { VendorPayment } from "@/modules/vendorPayments/model";
import { Expense, type ExpenseDoc } from "./model";
import type { ExpenseInput, ExpensePaymentInput } from "./schema";

type Owner = BusinessContext & { userId: Types.ObjectId };

const moneyError = (name: string) => new AppError("VALIDATION", { messageKey: `money.errors.${name}` });

/**
 * Records one expense (EXP-02). When a partner paid it personally, the same transaction credits that
 * partner once (PTR-05). The bill is attached afterwards, so a problem with the file never loses the
 * expense itself. The same `key` gives back the first expense instead of a second one.
 */
export async function addExpense(owner: Owner, key: string, input: ExpenseInput): Promise<string> {
  refuseFutureDate(input.date);
  if (input.payment) refuseFutureDate(input.payment.date, "paidOn");
  const { resultRef } = await withTransaction(() =>
    runIdempotent(owner, { scope: "expense", key, userId: owner.userId }, async () => {
      const doubt = input.bookingId ? await mayBeVendorWork(owner, new Types.ObjectId(input.bookingId), input) : false;
      if (doubt && !input.doubleCountOk) throw new AppError("VALIDATION", { fieldErrors: { doubleCountOk: "money.errors.doubleCount" } });
      const { number } = await issueNumber(owner, "EX");
      const [expense] = await Expense.create([
        {
          businessId: owner.businessId,
          createdBy: owner.userId,
          number,
          bookingId: input.bookingId ? new Types.ObjectId(input.bookingId) : null,
          doubleCountConfirmed: doubt,
          category: input.category,
          description: cleanText(input.description),
          amountPaise: input.amount,
          date: input.date,
          notes: cleanText(input.notes, { multiline: true }) || null,
          payments: input.payment ? [toPayment(input.payment)] : [],
        },
      ]);
      if (!expense) throw new Error("expense was not created");
      if (input.payment) await creditPartner(owner, expense, input.payment);
      await audit(owner, "payment", "expense.added", expense._id, {
        number,
        category: input.category,
        amountPaise: input.amount,
        date: input.date,
      });
      return expense._id.toHexString();
    }),
  );
  return resultRef;
}

/** The work of vendors that an expense of this category could be about. */
const VENDOR_WORK: Partial<Record<ExpenseCategory, readonly ServiceKey[]>> = {
  catering: ["catering", "mocktail-beverage"],
  decoration: ["decoration", "flower-decoration", "tent-furniture"],
  lighting: ["lighting"],
  photography: ["photography-videography"],
  transport: ["transport"],
  staff: ["hospitality-staff"],
  equipment: ["tent-furniture", "dj-sound"],
};

/**
 * EXP-04: what a vendor costs already counts in the profit, so entering it as an expense too would
 * count it twice. It looks like that when a vendor of this booking does the same kind of work, or
 * agreed to or received exactly this amount.
 */
async function mayBeVendorWork(owner: Owner, bookingId: Types.ObjectId, expense: Pick<ExpenseInput, "category" | "amount">): Promise<boolean> {
  if (!(await scoped(Booking, owner).findById(bookingId))) throw notFound();
  const work = await scoped(VendorAssignment, owner).find({ bookingId, agreedCostPaise: { $ne: null } });
  if (work.some((w) => w.agreedCostPaise === expense.amount || w.serviceKeys.some((k) => VENDOR_WORK[expense.category]?.includes(k)))) return true;
  return (await VendorPayment.exists({ businessId: owner.businessId, bookingId, status: "recorded", amountPaise: expense.amount })) !== null;
}

type Payment = NonNullable<ExpenseInput["payment"]>;

const toPayment = (p: Payment) => ({
  amountPaise: p.amountPaise,
  date: p.date,
  method: p.method,
  partnerId: p.partnerId ? new Types.ObjectId(p.partnerId) : null,
});

async function creditPartner(owner: Owner, expense: Pick<ExpenseDoc, "_id" | "number">, payment: Payment): Promise<void> {
  if (!payment.partnerId) return;
  await creditExpensePayment(owner, {
    partnerId: new Types.ObjectId(payment.partnerId),
    expenseId: expense._id,
    expenseNumber: expense.number,
    amountPaise: payment.amountPaise,
    date: payment.date,
    method: payment.method,
  });
}

/** Adds a payment to an expense that was not fully paid. */
export async function addExpensePayment(owner: Owner, input: ExpensePaymentInput): Promise<void> {
  refuseFutureDate(input.paidOn, "paidOn");
  const payment = { amountPaise: input.amount, date: input.paidOn, method: input.method, partnerId: input.partnerId };
  await withTransaction(async () => {
    const expense = await findExpense(owner, input.id);
    if (expense.status === "void") throw moneyError("alreadyVoid");
    if (expense.version !== input.version) throw conflict();
    if (input.amount > expenseDue(expense)) {
      throw new AppError("VALIDATION", { fieldErrors: { amount: "money.errors.moreThanDue" } });
    }
    const result = await Expense.updateOne(
      { _id: expense._id, version: input.version, status: "active" },
      { $push: { payments: toPayment(payment) }, $inc: { version: 1 } },
      { runValidators: true },
    );
    if (result.matchedCount === 0) throw conflict();
    await creditPartner(owner, expense, payment);
    await audit(owner, "payment", "expense.payment_added", expense._id, {
      number: expense.number,
      amountPaise: input.amount,
      date: input.paidOn,
    });
  });
}

/** Attaches the bill once; a wrong one is corrected by voiding the expense (PAY-08). */
export async function attachBill(owner: Owner, expenseId: string, assetId: string): Promise<void> {
  const files: MediaOwner = { ...owner, ownerKind: "business", ownerId: owner.businessId };
  const expense = await findExpense(owner, expenseId);
  if (expense.billAssetId?.equals(assetId)) return; // the same form sent twice
  if (expense.billAssetId) throw moneyError("billAttached");
  const asset = await finishUpload(files, new Types.ObjectId(assetId), "bill");
  const result = await Expense.updateOne(
    { _id: expense._id, businessId: owner.businessId, billAssetId: null, status: "active" },
    { $set: { billAssetId: asset._id }, $inc: { version: 1 } },
  );
  if (result.matchedCount === 0) {
    await removeAsset(files, asset._id);
    throw moneyError(expense.status === "void" ? "alreadyVoid" : "billAttached");
  }
  await audit(owner, "payment", "expense.bill_added", expense._id, { number: expense.number });
}

/** Voids an expense and, with it, whatever was credited to partners for paying it. */
export async function voidExpense(owner: Owner, input: { id: string; reason: string }): Promise<void> {
  const reason = cleanText(input.reason, { maxLength: 500 });
  await withTransaction(async () => {
    const expense = await findExpense(owner, input.id);
    const result = await Expense.updateOne(
      { _id: expense._id, status: "active" },
      {
        $set: { status: "void", voidReason: reason, voidedAt: new Date(), voidedBy: owner.userId },
        $inc: { version: 1 },
      },
    );
    if (result.matchedCount === 0) throw moneyError("alreadyVoid");
    await voidExpenseCredits(owner, expense._id, reason);
    await audit(owner, "void", "expense.voided", expense._id, {
      number: expense.number,
      amountPaise: expense.amountPaise,
      reason,
    });
  });
}

async function findExpense(owner: Owner, id: string): Promise<ExpenseDoc> {
  const expense = await Expense.findOne({ _id: new Types.ObjectId(id), businessId: owner.businessId }).lean();
  if (!expense) throw notFound();
  return expense;
}

async function audit(
  owner: Owner,
  category: "payment" | "void",
  action: string,
  id: Types.ObjectId,
  after: Record<string, unknown>,
): Promise<void> {
  await recordAudit(owner, {
    actorUserId: owner.userId,
    actorRole: "owner",
    category,
    action,
    entity: "expense",
    entityId: id.toHexString(),
    after,
  });
}
