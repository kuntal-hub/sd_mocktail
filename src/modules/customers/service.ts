import { Types } from "mongoose";
import { AppError, conflict, notFound } from "@/core/errors";
import type { BusinessContext } from "@/lib/db/scoped";
import { cleanText, digitsOnly, searchKey } from "@/lib/sanitize";
import { Customer } from "./model";
import type { AddressInput, CustomerDetails, CustomerRecordInput, EmailChoices } from "./schema";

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

export interface Guest {
  name: string;
  phone: string;
  email: string | null;
  locale: "en" | "bn";
  source: "quick_quote" | "contact" | "owner";
}

/**
 * The customer record of someone who writes without an account. A record made the same way earlier is
 * used again (same email, or same phone). A registered customer's record is never touched: an email
 * typed into a public form proves nothing (D-012). Call inside withTransaction().
 */
export async function findOrCreateGuest(ctx: BusinessContext, guest: Guest): Promise<Types.ObjectId> {
  const phoneDigits = digitsOnly(guest.phone);
  const same = guest.email ? { email: guest.email } : { phoneDigits };
  const existing = await Customer.findOne(
    { businessId: ctx.businessId, userId: null, archivedAt: null, anonymizedAt: null, ...same },
    { _id: 1 },
  )
    .sort({ createdAt: 1 })
    .lean();
  if (existing) return existing._id;
  const [created] = await Customer.create([
    { ...guest, businessId: ctx.businessId, nameLower: searchKey(guest.name), phoneDigits },
  ]);
  if (!created) throw new Error("customer was not created");
  return created._id;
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
        blockedReason: null,
        deletionRequestedAt: null,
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

/**
 * The owner adds or changes a customer record (ADM-02.a). With a login, the email stays as it is,
 * because it is what they sign in with. Returns the login to change along, if there is one.
 */
export async function saveCustomerRecord(
  owner: BusinessContext & { userId: Types.ObjectId },
  input: CustomerRecordInput,
): Promise<{ id: Types.ObjectId; userId: Types.ObjectId | null }> {
  const name = cleanText(input.name);
  const fields = {
    name,
    nameLower: searchKey(name),
    phone: input.phone,
    phoneDigits: digitsOnly(input.phone),
    locale: input.locale,
    ownerNotes: cleanText(input.ownerNotes, { multiline: true, maxLength: 5000 }) || null,
  };
  if (!input.id) {
    await refuseTakenEmail(owner, input.email, null);
    const [created] = await Customer.create([
      { businessId: owner.businessId, createdBy: owner.userId, ...fields, email: input.email || null, source: "owner" },
    ]);
    if (!created) throw new Error("customer was not created");
    return { id: created._id, userId: null };
  }
  const id = new Types.ObjectId(input.id);
  const before = await Customer.findOne({ _id: id, businessId: owner.businessId, anonymizedAt: null }).lean();
  if (!before) throw notFound();
  const email = before.userId ? before.email : input.email || null;
  if (email !== before.email) await refuseTakenEmail(owner, input.email, id);
  const result = await Customer.updateOne(
    { _id: id, businessId: owner.businessId, version: input.version },
    { $set: { ...fields, email }, $inc: { version: 1 } },
    { runValidators: true },
  );
  if (result.matchedCount === 0) throw conflict();
  return { id, userId: before.userId ?? null };
}

async function refuseTakenEmail(ctx: BusinessContext, email: string, except: Types.ObjectId | null): Promise<void> {
  if (!email) return;
  const taken = await Customer.exists({
    businessId: ctx.businessId,
    email,
    archivedAt: null,
    ...(except ? { _id: { $ne: except } } : {}),
  });
  if (taken) throw new AppError("VALIDATION", { fieldErrors: { email: "validation.emailTaken" } });
}

/** Marks the record blocked or not; users/service.ts blocks the login in the same transaction. */
export async function setCustomerBlocked(
  ctx: BusinessContext,
  customerId: Types.ObjectId,
  blocked: { at: Date; reason: string } | null,
): Promise<{ userId: Types.ObjectId | null }> {
  const row = await Customer.findOneAndUpdate(
    { _id: customerId, businessId: ctx.businessId, anonymizedAt: null },
    { $set: { blockedAt: blocked?.at ?? null, blockedReason: blocked?.reason ?? null }, $inc: { version: 1 } },
    { returnDocument: "after" },
  ).lean();
  if (!row) throw notFound();
  return { userId: row.userId ?? null };
}
