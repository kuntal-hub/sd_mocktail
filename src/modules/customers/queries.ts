import type { Types } from "mongoose";
import { limits } from "@/config/limits";
import { notFound } from "@/core/errors";
import type { NotificationGroup } from "@/core/notifications";
import { objectIdString } from "@/core/validation";
import { connectDb } from "@/lib/db/mongoose";
import { personSearch } from "@/lib/db/person-search";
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

/** For removing what else a person sent us (SEC-12). */
export async function findCustomerContact(ctx: BusinessContext, customerId: Types.ObjectId): Promise<{ email: string | null; phone: string | null }> {
  const row = await scoped(Customer, ctx, { includeArchived: true }).findById(customerId);
  return { email: row?.email ?? null, phone: row?.phone ?? null };
}

/** The login of a customer record, or null for someone without an account. */
export async function findCustomerUser(ctx: BusinessContext, customerId: Types.ObjectId): Promise<Types.ObjectId | null> {
  await connectDb();
  const row = await scoped(Customer, ctx).findById(customerId);
  return row && !row.blockedAt ? (row.userId ?? null) : null;
}

export async function findPersonName(ctx: BusinessContext, customerId: Types.ObjectId): Promise<string> {
  const row = await scoped(Customer, ctx, { includeArchived: true }).findById(customerId);
  return row?.name ?? "";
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

export const CUSTOMER_VIEWS = ["all", "blocked", "deletion"] as const;
export type CustomerView = (typeof CUSTOMER_VIEWS)[number];

export interface CustomerListItem {
  id: string;
  name: string;
  phone: string;
  email: string;
  createdAt: Date;
  registered: boolean;
  blocked: boolean;
  deletionRequested: boolean;
}

/** The owner's list. People whose details were removed are not listed; their records stay reachable. */
export async function listCustomers(
  ctx: BusinessContext,
  { q, view, page }: { q: string; view: CustomerView; page: number },
): Promise<{ items: CustomerListItem[]; totalPages: number }> {
  await connectDb();
  const size = limits.pagination.defaultPageSize;
  const where = {
    anonymizedAt: null,
    ...(view === "blocked" ? { blockedAt: { $ne: null } } : {}),
    ...(view === "deletion" ? { deletionRequestedAt: { $ne: null } } : {}),
    ...personSearch(q, "nameLower"),
  };
  const customers = scoped(Customer, ctx);
  const [rows, total] = await Promise.all([
    customers.find(where).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * size).limit(size),
    customers.countDocuments(where),
  ]);
  return {
    items: rows.map((r) => ({
      id: r._id.toHexString(),
      name: r.name,
      phone: r.phone ?? "",
      email: r.email ?? "",
      createdAt: r.createdAt,
      registered: Boolean(r.userId),
      blocked: Boolean(r.blockedAt),
      deletionRequested: Boolean(r.deletionRequestedAt),
    })),
    totalPages: Math.max(1, Math.ceil(total / size)),
  };
}

/** Everything the owner sees about one customer. Never send this to anyone else. */
export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  locale: "en" | "bn";
  ownerNotes: string;
  version: number;
  source: "self" | "owner" | "quick_quote" | "contact";
  registered: boolean;
  createdAt: Date;
  blockedAt: Date | null;
  blockedReason: string | null;
  deletionRequestedAt: Date | null;
  anonymized: Date | null;
  addresses: CustomerAddress[];
}

export async function getCustomerRecord(ctx: BusinessContext, id: string): Promise<CustomerRecord | null> {
  if (!objectIdString.safeParse(id).success) return null;
  await connectDb();
  const row = await scoped(Customer, ctx).findById(id);
  if (!row) return null;
  return {
    id: row._id.toHexString(),
    name: row.name,
    phone: row.phone ?? "",
    email: row.email ?? "",
    locale: row.locale,
    ownerNotes: row.ownerNotes ?? "",
    version: row.version,
    source: row.source,
    registered: Boolean(row.userId),
    createdAt: row.createdAt,
    blockedAt: row.blockedAt ?? null,
    blockedReason: row.blockedReason ?? null,
    deletionRequestedAt: row.deletionRequestedAt ?? null,
    anonymized: row.anonymizedAt ?? null,
    addresses: toAddresses(row.addresses),
  };
}

/** Every customer, oldest first, for the owner's export. Never send this to anyone else. */
export async function allCustomers(ctx: BusinessContext) {
  await connectDb();
  const rows = await scoped(Customer, ctx).find({ anonymizedAt: null }).sort({ createdAt: 1, _id: 1 });
  return rows.map((r) => ({
    name: r.name,
    phone: r.phone ?? "",
    email: r.email ?? "",
    locale: r.locale,
    registered: Boolean(r.userId),
    blocked: Boolean(r.blockedAt),
    createdAt: r.createdAt,
    addresses: toAddresses(r.addresses),
    ownerNotes: r.ownerNotes ?? "",
  }));
}
