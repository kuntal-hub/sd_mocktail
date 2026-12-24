import type { Types } from "mongoose";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Customer } from "./model";

export async function findCustomerIdByUser(
  ctx: BusinessContext,
  userId: Types.ObjectId,
): Promise<Types.ObjectId | null> {
  await connectDb();
  const row = await scoped(Customer, ctx).findOne({ userId });
  return row && !row.blockedAt ? row._id : null;
}

export async function countCustomers(ctx: BusinessContext): Promise<number> {
  await connectDb();
  return scoped(Customer, ctx).countDocuments({ anonymizedAt: null });
}
