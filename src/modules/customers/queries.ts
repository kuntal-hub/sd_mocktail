import type { Types } from "mongoose";
import { notFound } from "@/core/errors";
import type { NotificationGroup } from "@/core/notifications";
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

/** Email groups this customer switched off (CUS-03). */
export async function findCustomerEmailOff(ctx: BusinessContext, userId: Types.ObjectId): Promise<NotificationGroup[]> {
  await connectDb();
  const row = await scoped(Customer, ctx).findOne({ userId });
  return (row?.notificationPrefs?.emailOff ?? []) as NotificationGroup[];
}

export interface CustomerAddress {
  id: string;
  label: string;
  line1: string;
  line2: string;
  area: string;
  city: string;
  pin: string;
  isDefault: boolean;
}

/** What a customer sees about themselves. Never the owner's notes or how the record was made. */
export interface CustomerProfile {
  name: string;
  email: string;
  phone: string;
  locale: "en" | "bn";
  version: number;
  addresses: CustomerAddress[];
  emails: { updates: boolean; reminders: boolean };
  deletionRequestedAt: string | null;
}

export async function getCustomerProfile(ctx: BusinessContext, customerId: Types.ObjectId): Promise<CustomerProfile> {
  await connectDb();
  const row = await scoped(Customer, ctx).findById(customerId);
  if (!row) throw notFound();
  const off = row.notificationPrefs?.emailOff ?? [];
  return {
    name: row.name,
    email: row.email ?? "",
    phone: row.phone ?? "",
    locale: row.locale,
    version: row.version,
    addresses: toAddresses(row.addresses),
    emails: { updates: !off.includes("updates"), reminders: !off.includes("reminders") },
    deletionRequestedAt: row.deletionRequestedAt?.toISOString() ?? null,
  };
}

type StoredAddress = {
  _id?: Types.ObjectId | null;
  label: string;
  line1: string;
  line2?: string | null;
  area?: string | null;
  city: string;
  pin?: string | null;
  isDefault: boolean;
};

export function toAddresses(rows: StoredAddress[]): CustomerAddress[] {
  return rows.map((a) => ({
    id: String(a._id ?? ""),
    label: a.label,
    line1: a.line1,
    line2: a.line2 ?? "",
    area: a.area ?? "",
    city: a.city,
    pin: a.pin ?? "",
    isDefault: a.isDefault,
  }));
}
