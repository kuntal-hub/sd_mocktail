import { Types } from "mongoose";
import { AppError, conflict, notFound } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { cleanText, digitsOnly, searchKey } from "@/lib/sanitize";
import { Customer } from "./model";
import type { AddressInput, CustomerDetails, EmailChoices } from "./schema";

export const MAX_ADDRESSES = 10;

export interface RegisteredCustomer {
  userId: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  locale: "en" | "bn";
}

/**
 * Gives a newly registered person their customer profile. If the owner (or a quick quote) already
 * made one with this email, that profile is linked instead, so its history stays together. Only the
 * email counts, because it has just been proven by a code; the phone has not (D-012).
 * Call inside withTransaction() with the user creation.
 */
export async function createOrLinkCustomer(
  ctx: BusinessContext,
  person: RegisteredCustomer,
): Promise<{ customerId: Types.ObjectId; linked: boolean; blockedAt: Date | null }> {
  const contact = {
    userId: person.userId,
    name: person.name,
    nameLower: searchKey(person.name),
    phone: person.phone,
    phoneDigits: digitsOnly(person.phone),
    locale: person.locale,
  };
  const linked = await Customer.findOneAndUpdate(
    {
      businessId: ctx.businessId,
      email: person.email,
      userId: null,
      archivedAt: null,
      anonymizedAt: null,
    },
    { $set: contact, $inc: { version: 1 } },
    { returnDocument: "after", sort: { createdAt: 1 }, runValidators: true },
  ).lean();
  if (linked) return { customerId: linked._id, linked: true, blockedAt: linked.blockedAt ?? null };

  const [created] = await Customer.create([
    { businessId: ctx.businessId, createdBy: person.userId, ...contact, email: person.email, source: "self" },
  ]);
  if (!created) throw new Error("customer was not created");
  return { customerId: created._id, linked: false, blockedAt: null };
}

/** The customer part of a profile change; users/service.ts changes the login in the same transaction. */
export async function updateCustomerDetails(
  ctx: BusinessContext,
  customerId: Types.ObjectId,
  input: CustomerDetails,
): Promise<void> {
  const name = cleanText(input.name);
  const result = await Customer.updateOne(
    { _id: customerId, businessId: ctx.businessId, version: input.version },
    {
      $set: {
        name,
        nameLower: searchKey(name),
        phone: input.phone,
        phoneDigits: digitsOnly(input.phone),
        locale: input.locale,
      },
      $inc: { version: 1 },
    },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw conflict();
}

/** Adds or changes a saved address. One address is always the usual one. */
export async function saveCustomerAddress(
  ctx: BusinessContext,
  customerId: Types.ObjectId,
  input: AddressInput,
): Promise<void> {
  await changeAddresses(ctx, customerId, (list) => {
    const next = {
      label: cleanText(input.label),
      line1: cleanText(input.line1),
      line2: cleanText(input.line2) || null,
      area: cleanText(input.area) || null,
      city: cleanText(input.city),
      pin: input.pin || null,
      isDefault: input.isDefault,
    };
    let rows: AddressRow[];
    if (input.id) {
      if (!list.some((a) => String(a._id) === input.id)) throw notFound();
      rows = list.map((a) => (String(a._id) === input.id ? { ...next, _id: a._id } : a));
    } else {
      if (list.length >= MAX_ADDRESSES) throw new AppError("QUOTA_EXCEEDED", { messageKey: "account.addresses.full" });
      rows = [...list, { ...next, _id: new Types.ObjectId() }];
    }
    const chosen = input.isDefault ? (input.id || String(rows.at(-1)!._id)) : null;
    return chosen ? rows.map((a) => ({ ...a, isDefault: String(a._id) === chosen })) : rows;
  });
}

export async function removeCustomerAddress(ctx: BusinessContext, customerId: Types.ObjectId, id: string): Promise<void> {
  await changeAddresses(ctx, customerId, (list) => {
    if (!list.some((a) => String(a._id) === id)) throw notFound();
    return list.filter((a) => String(a._id) !== id);
  });
}

interface AddressRow {
  _id: Types.ObjectId;
  label: string;
  line1: string;
  line2: string | null;
  area: string | null;
  city: string;
  pin: string | null;
  isDefault: boolean;
}

async function changeAddresses(
  ctx: BusinessContext,
  customerId: Types.ObjectId,
  change: (list: AddressRow[]) => AddressRow[],
): Promise<void> {
  const row = await Customer.findOne(
    { _id: customerId, businessId: ctx.businessId },
    { addresses: 1, version: 1 },
  ).lean();
  if (!row) throw notFound();
  const addresses = change(row.addresses as unknown as AddressRow[]);
  if (addresses.length > 0 && !addresses.some((a) => a.isDefault)) addresses[0] = { ...addresses[0]!, isDefault: true };
  const result = await Customer.updateOne(
    { _id: customerId, businessId: ctx.businessId, version: row.version },
    { $set: { addresses }, $inc: { version: 1 } },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw conflict();
}

export async function setCustomerEmailChoices(
  ctx: BusinessContext,
  customerId: Types.ObjectId,
  choices: EmailChoices,
): Promise<void> {
  const emailOff = (["updates", "reminders"] as const).filter((group) => !choices[group]);
  await Customer.updateOne(
    { _id: customerId, businessId: ctx.businessId },
    { $set: { "notificationPrefs.emailOff": emailOff }, $inc: { version: 1 } },
  );
}

/** Sets or clears the request; returns false when nothing changed (a double tap). */
export async function setDeletionRequest(
  ctx: BusinessContext,
  customerId: Types.ObjectId,
  requested: boolean,
): Promise<boolean> {
  const result = await Customer.updateOne(
    { _id: customerId, businessId: ctx.businessId, deletionRequestedAt: requested ? null : { $ne: null } },
    { $set: { deletionRequestedAt: requested ? new Date() : null }, $inc: { version: 1 } },
  );
  return result.modifiedCount === 1;
}

/**
 * Removes everything that identifies the person and keeps the record itself, because bookings,
 * payments and receipts must still point at a customer (SEC-12). Call inside a transaction with the
 * deletion of the login.
 */
export async function anonymizeCustomer(ctx: BusinessContext, customerId: Types.ObjectId): Promise<Types.ObjectId | null> {
  const before = await Customer.findOneAndUpdate(
    { _id: customerId, businessId: ctx.businessId, anonymizedAt: null },
    {
      $set: {
        userId: null,
        name: "Deleted customer",
        nameLower: "deleted customer",
        email: null,
        phone: null,
        phoneDigits: null,
        addresses: [],
        ownerNotes: null,
        notificationPrefs: { emailOff: [] },
        anonymizedAt: new Date(),
      },
      $unset: { referralCode: 1 },
      $inc: { version: 1 },
    },
    { returnDocument: "before" },
  ).lean();
  if (!before) throw notFound();
  return before.userId ?? null;
}
