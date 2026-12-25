"use server";

import { refresh } from "next/cache";
import { requestKey } from "@/core/money-form";
import { type Result, toResult } from "@/core/result";
import { type OwnerActor, requireOwner } from "@/lib/auth/guards";
import { billForm, expenseForm, expensePaymentForm, voidExpenseForm } from "./schema";
import { addExpense, addExpensePayment, attachBill, voidExpense } from "./service";

/** Expenses are for the owner only (§16.1). */
async function asOwner<T>(work: (owner: OwnerActor) => Promise<T>): Promise<Result<T>> {
  const result = await toResult(async () => work(await requireOwner()));
  if (result.ok) refresh();
  return result;
}

/** Saves the expense, then its bill. `billSaved` is false when only the file could not be attached. */
export async function addExpenseAction(
  key: unknown,
  input: unknown,
): Promise<Result<{ id: string; billSaved: boolean }>> {
  return asOwner(async (owner) => {
    const data = expenseForm.parse(input);
    const id = await addExpense(owner, requestKey.parse(key), data);
    if (!data.billAssetId) return { id, billSaved: true };
    const bill = await toResult(() => attachBill(owner, id, data.billAssetId));
    return { id, billSaved: bill.ok };
  });
}

export async function addExpensePaymentAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await addExpensePayment(owner, expensePaymentForm.parse(input));
    return null;
  });
}

export async function attachBillAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    const { id, assetId } = billForm.parse(input);
    await attachBill(owner, id, assetId);
    return null;
  });
}

export async function voidExpenseAction(input: unknown): Promise<Result<null>> {
  return asOwner(async (owner) => {
    await voidExpense(owner, voidExpenseForm.parse(input));
    return null;
  });
}
