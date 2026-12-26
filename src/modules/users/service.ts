import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Types } from "mongoose";
import { PRIVACY_POLICY_VERSION } from "@/config/legal";
import { limits } from "@/config/limits";
import { AppError } from "@/core/errors";
import type { Role } from "@/core/permissions";
import { connectDb } from "@/lib/db/mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { getEnv } from "@/lib/env";
import type { Locale } from "@/lib/i18n/routing";
import { cleanText } from "@/lib/sanitize";
import type { CustomerDetails, CustomerRecordInput } from "@/modules/customers/schema";
import {
  anonymizeCustomer,
  createOrLinkCustomer,
  saveCustomerRecord,
  setCustomerBlocked,
  setDeletionRequest,
  updateCustomerDetails,
} from "@/modules/customers/service";
import { forgetConcepts } from "@/modules/concepts/service";
import { forgetDesigns } from "@/modules/designs/service";
import { removeFilesOf } from "@/modules/media/service";
import { forgetEnquirer } from "@/modules/enquiries/service";
import { forgetPlanDrafts } from "@/modules/events/service";
import { forgetMenus } from "@/modules/menus/service";
import { forgetPerson, notify, sendAccountEmail, sendQueuedEmails } from "@/modules/notifications/service";
import { recordAudit } from "@/modules/system/service";
import type { VendorDetails, VendorRecordInput } from "@/modules/vendors/schema";
import { createOrLinkVendor, saveVendorRecord, updateVendorDetails } from "@/modules/vendors/service";
import { Account, PendingRegistration, type PendingRegistrationDoc, Session, User } from "./model";
import { hashToken } from "./queries";
import type { CustomerRegistration, VendorRegistration } from "./schema";

const PENDING_LIFETIME_MS = 60 * 60 * 1000;

/** Six digits are easy to guess from a plain hash, so the stored hash is keyed with the app secret. */
function hashCode(tokenHash: string, code: string): string {
  return createHmac("sha256", getEnv().authSecret).update(`register:${tokenHash}:${code}`).digest("hex");
}

function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const newCode = () => randomInt(0, 1_000_000).toString().padStart(6, "0");
const codeExpiry = () => new Date(Date.now() + limits.otp.expiresInSeconds * 1000);

export type RegistrationInput =
  | { role: "customer"; data: CustomerRegistration }
  | { role: "vendor"; data: VendorRegistration };

/**
 * Step 1 of registering (D-092). Always answers the same way (SEC-05): a new address gets a code;
 * an address with an account gets a "you already have an account" email, and no code will ever match.
 * The returned token goes into an http-only cookie.
 */
export async function startRegistration(
  ctx: BusinessContext,
  input: RegistrationInput,
  locale: Locale,
): Promise<{ token: string }> {
  await connectDb();
  const { data } = input;
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const passwordHash = await hashPassword(data.password);
  const existing = await User.findOne({ email: data.email }, { name: 1, locale: 1 }).lean();
  const code = newCode();
  const now = new Date();

  await PendingRegistration.create([
    {
      businessId: ctx.businessId,
      tokenHash,
      role: input.role,
      email: data.email,
      name: cleanText(data.name),
      phone: data.phone,
      locale,
      passwordHash,
      consentAt: now,
      consentVersion: PRIVACY_POLICY_VERSION,
      vendor:
        input.role === "vendor"
          ? {
              businessName: cleanText(input.data.businessName),
              serviceKeys: [...new Set(input.data.serviceKeys)],
              areaNotes: cleanText(input.data.areaNotes),
            }
          : null,
      codeHash: existing ? null : hashCode(tokenHash, code),
      codeExpiresAt: codeExpiry(),
      expiresAt: new Date(now.getTime() + PENDING_LIFETIME_MS),
    },
  ]);

  if (existing) {
    await sendAccountEmail(ctx, {
      type: "accountExists",
      to: data.email,
      locale: existing.locale ?? locale,
      name: existing.name,
    });
  } else {
    await sendAccountEmail(ctx, { type: "verifyEmail", to: data.email, locale, name: data.name, code });
  }
  return { token };
}

const registrationExpired = () =>
  new AppError("NOT_FOUND", { messageKey: "auth.errors.registrationExpired" });


/** Sends a fresh code; the old one stops working. Behaves the same for an address with an account. */
export async function resendRegistrationCode(ctx: BusinessContext, token: string): Promise<void> {
  await connectDb();
  const tokenHash = hashToken(token);
  const row = await PendingRegistration.findOne({ tokenHash, expiresAt: { $gt: new Date() } }).lean();
  if (!row) throw registrationExpired();
  const code = newCode();
  // Tries and expiry start again for a known address too; otherwise the difference would show (SEC-05).
  const codeHash = row.codeHash ? hashCode(tokenHash, code) : null;
  await PendingRegistration.updateOne(
    { _id: row._id },
    { $set: { codeHash, codeExpiresAt: codeExpiry(), attempts: 0 } },
  );
  if (!codeHash) return;
  await sendAccountEmail(ctx, {
    type: "verifyEmail",
    to: row.email,
    locale: row.locale,
    name: row.name,
    code,
  });
}

export interface NewAccount {
  userId: Types.ObjectId;
  email: string;
  role: Role;
}

/**
 * Step 2: the right code creates the user, their password and their profile in one transaction.
 * Each try is counted before the code is compared, so parallel guesses cannot pass the limit.
 */
export async function completeRegistration(
  ctx: BusinessContext,
  token: string,
  code: string,
): Promise<NewAccount> {
  await connectDb();
  const tokenHash = hashToken(token);
  const now = new Date();
  const row = await PendingRegistration.findOneAndUpdate(
    { tokenHash, expiresAt: { $gt: now } },
    { $inc: { attempts: 1 } },
    { returnDocument: "after" },
  ).lean();
  if (!row) throw registrationExpired();
  if (row.attempts > limits.otp.maxAttempts || row.codeExpiresAt <= now) {
    throw new AppError("VALIDATION", { messageKey: "auth.errors.codeExpired" });
  }
  if (!row.codeHash || !sameHash(row.codeHash, hashCode(tokenHash, code))) {
    throw new AppError("VALIDATION", {
      messageKey: "auth.errors.codeInvalid",
      fieldErrors: { code: "auth.errors.codeInvalid" },
    });
  }

  try {
    const { account, emails } = await withTransaction(() => createAccountFrom(ctx, row));
    await sendQueuedEmails(ctx, emails);
    return account;
  } catch (error) {
    if (isDuplicateKey(error)) {
      // The same person registered twice in two tabs. They have proven the address, so say so.
      throw new AppError("DUPLICATE", { messageKey: "auth.errors.accountExists" });
    }
    throw error;
  }
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 11000;
}

async function createAccountFrom(
  ctx: BusinessContext,
  row: PendingRegistrationDoc,
): Promise<{ account: NewAccount; emails: Types.ObjectId[] }> {
  const claimed = await PendingRegistration.deleteOne({ _id: row._id });
  if (claimed.deletedCount !== 1) throw registrationExpired();

  const userId = await insertUser(ctx, {
    role: row.role,
    name: row.name,
    email: row.email,
    phone: row.phone,
    locale: row.locale,
    passwordHash: row.passwordHash,
    consentAt: row.consentAt,
    consentVersion: row.consentVersion,
  });

  let entityId: Types.ObjectId;
  let needsDecision = false;
  if (row.role === "vendor") {
    if (!row.vendor) throw new Error("vendor registration without vendor details");
    const vendor = await createOrLinkVendor(ctx, {
      userId,
      businessName: row.vendor.businessName,
      contactPerson: row.name,
      email: row.email,
      phone: row.phone,
      serviceKeys: row.vendor.serviceKeys,
      areaNotes: row.vendor.areaNotes,
    });
    entityId = vendor.vendorId;
    needsDecision = vendor.status === "pending";
  } else {
    const customer = await createOrLinkCustomer(ctx, {
      userId,
      name: row.name,
      email: row.email,
      phone: row.phone,
      locale: row.locale,
    });
    entityId = customer.customerId;
    if (customer.blockedAt) {
      await User.updateOne({ _id: userId }, { $set: { blockedAt: customer.blockedAt } });
    }
  }
  await recordAudit(ctx, {
    actorUserId: userId,
    actorRole: row.role,
    category: "auth",
    action: "account.registered",
    entity: row.role,
    entityId: entityId.toHexString(),
  });
  const id = entityId.toHexString();
  const emails =
    row.role === "vendor"
      ? !needsDecision
        ? [] // the owner added and approved this vendor before; there is nothing to decide
        : await notify(ctx, "newVendor", {
          to: "owner",
          params: { business: row.vendor?.businessName ?? row.name, name: row.name },
          link: `/admin/vendors/${id}`,
        })
      : await notify(ctx, "newCustomer", { to: "owner", params: { name: row.name }, link: `/admin/customers/${id}` });
  return { account: { userId, email: row.email, role: row.role }, emails };
}

interface NewUser {
  role: Role;
  name: string;
  email: string;
  phone: string | null;
  locale: Locale;
  passwordHash: string;
  consentAt: Date | null;
  consentVersion: string | null;
}

/** Inserts the user and their password. Only for an email that is already proven. */
async function insertUser(ctx: BusinessContext, user: NewUser): Promise<Types.ObjectId> {
  const { passwordHash, ...fields } = user;
  const userId = new Types.ObjectId();
  await User.create([{ _id: userId, businessId: ctx.businessId, emailVerified: true, ...fields }]);
  await Account.create([
    { userId, accountId: userId.toHexString(), providerId: "credential", password: passwordHash },
  ]);
  return userId;
}

// ---------------------------------------------------------------------------------------------
// The owner (SEC-10): created and recovered only from the terminal
// ---------------------------------------------------------------------------------------------

export class OwnerScriptError extends Error {}

/** Refuses a second owner; the unique index refuses it too if two scripts run together. */
export async function createOwner(
  ctx: BusinessContext,
  input: { name: string; email: string; password: string },
): Promise<Types.ObjectId> {
  await connectDb();
  await User.init();
  const refusal = "An owner already exists. Use `pnpm owner:reset` to recover access.";
  if (await User.exists({ businessId: ctx.businessId, role: "owner" })) throw new OwnerScriptError(refusal);
  const email = input.email.trim().toLowerCase();
  if (await User.exists({ email })) {
    throw new OwnerScriptError("This email already belongs to a customer or vendor account. Use another one.");
  }
  const passwordHash = await hashPassword(input.password);
  try {
    return await withTransaction(async () => {
      const userId = await insertUser(ctx, {
        role: "owner",
        name: cleanText(input.name),
        email,
        phone: null,
        locale: "en",
        passwordHash,
        consentAt: null,
        consentVersion: null,
      });
      await recordAudit(ctx, {
        actorRole: "system",
        category: "auth",
        action: "owner.created",
        entity: "user",
        entityId: userId.toHexString(),
      });
      return userId;
    });
  } catch (error) {
    if (isDuplicateKey(error)) throw new OwnerScriptError(refusal);
    throw error;
  }
}

/** Sets a new owner password, turns two-step sign-in off and signs the owner out everywhere. */
export async function resetOwner(ctx: BusinessContext, password: string): Promise<{ email: string }> {
  await connectDb();
  const passwordHash = await hashPassword(password);
  return withTransaction(async (session) => {
    const owner = await User.findOne({ businessId: ctx.businessId, role: "owner" }).lean();
    if (!owner) throw new OwnerScriptError("There is no owner yet. Run `pnpm owner:create` first.");
    await Account.updateOne(
      { userId: owner._id, providerId: "credential" },
      { $set: { password: passwordHash, accountId: owner._id.toHexString() } },
      { upsert: true },
    );
    await User.updateOne({ _id: owner._id }, { $set: { twoFactorEnabled: false } });
    await User.db.collection("twoFactors").deleteMany({ userId: owner._id }, { session });
    await Session.deleteMany({ userId: owner._id });
    await recordAudit(ctx, {
      actorRole: "system",
      category: "auth",
      action: "owner.reset",
      entity: "user",
      entityId: owner._id.toHexString(),
    });
    return { email: owner.email };
  });
}

// ---------------------------------------------------------------------------------------------
// Blocking and sessions (SEC-11, CUS-03)
// ---------------------------------------------------------------------------------------------

/** Blocks a customer or vendor login and signs it out everywhere at once. Never the owner. */
export async function setUserBlocked(
  ctx: BusinessContext,
  userId: Types.ObjectId,
  blocked: { at: Date; reason: string } | null,
): Promise<void> {
  await User.updateOne(
    { _id: userId, businessId: ctx.businessId, role: { $ne: "owner" } },
    { $set: { blockedAt: blocked?.at ?? null, blockedReason: blocked?.reason ?? null } },
  );
  if (blocked) await Session.deleteMany({ userId });
}

/** Signs one device out. False when this person has no such device. */
export async function deleteSession(userId: Types.ObjectId, sessionId: Types.ObjectId): Promise<boolean> {
  await connectDb();
  return (await Session.deleteOne({ _id: sessionId, userId })).deletedCount === 1;
}

export async function deleteOtherSessions(userId: Types.ObjectId, keepSessionId: string): Promise<number> {
  await connectDb();
  const result = await Session.deleteMany({
    userId,
    _id: { $ne: new Types.ObjectId(keepSessionId) },
  });
  return result.deletedCount;
}

// ---------------------------------------------------------------------------------------------
// The person's own account (CUS-03, SEC-12)
// ---------------------------------------------------------------------------------------------

type CustomerSelf = BusinessContext & { userId: Types.ObjectId; customerId: Types.ObjectId; name: string };
type VendorSelf = BusinessContext & { userId: Types.ObjectId; vendorId: Types.ObjectId };

/** Name, phone and language live on the login and on the profile; both change together. */
export async function updateOwnCustomerDetails(self: CustomerSelf, input: CustomerDetails): Promise<void> {
  await withTransaction(async () => {
    await updateCustomerDetails(self, self.customerId, input);
    await User.updateOne(
      { _id: self.userId, businessId: self.businessId },
      { $set: { name: cleanText(input.name), phone: input.phone, locale: input.locale } },
    );
  });
}

export async function updateOwnVendorDetails(self: VendorSelf, input: VendorDetails): Promise<void> {
  await withTransaction(async () => {
    await updateVendorDetails(self, self.vendorId, input);
    await User.updateOne(
      { _id: self.userId, businessId: self.businessId },
      { $set: { name: cleanText(input.contactPerson), phone: input.phone, locale: input.locale } },
    );
  });
}

/** The customer asks for deletion, or takes the request back. The owner is told once per request. */
export async function requestAccountDeletion(self: CustomerSelf, requested: boolean): Promise<void> {
  const emails = await withTransaction(async () => {
    const changed = await setDeletionRequest(self, self.customerId, requested);
    if (!changed) return [];
    const id = self.customerId.toHexString();
    await recordAudit(self, {
      actorUserId: self.userId,
      actorRole: "customer",
      category: "status",
      action: requested ? "customer.deletion_requested" : "customer.deletion_withdrawn",
      entity: "customer",
      entityId: id,
    });
    return requested
      ? notify(self, "deletionRequest", { to: "owner", params: { name: self.name }, link: `/admin/customers/${id}` })
      : [];
  });
  await sendQueuedEmails(self, emails);
}

/**
 * The owner carries out a deletion (SEC-12): the login, its sessions, notifications and email log go;
 * the customer record stays without personal details, so financial records still point somewhere.
 */
export async function deleteCustomerAccount(
  owner: BusinessContext & { userId: Types.ObjectId },
  customerId: Types.ObjectId,
): Promise<void> {
  // Loaded only here: it reaches cost files marked "server-only", which the owner:create and
  // owner:reset scripts cannot load, and they import this file.
  const { forgetQuotedCustomer } = await import("@/modules/quotations/service");
  const { forgetEventPeople } = await import("@/modules/family/service");
  const { forgetReviews } = await import("@/modules/reviews/customer-service");
  const { forgetTastings } = await import("@/modules/tastings/service");
  await withTransaction(async () => {
    let login: { userId: Types.ObjectId; email: string } | null = null;
    await forgetEnquirer(owner, customerId);
    await forgetQuotedCustomer(owner, customerId);
    const userId = await anonymizeCustomer(owner, customerId);
    if (userId) {
      const user = await User.findOneAndDelete({ _id: userId, businessId: owner.businessId, role: "customer" }).lean();
      if (!user) throw new Error("customer login was not found");
      await Session.deleteMany({ userId });
      await Account.deleteMany({ userId });
      await forgetPerson(owner, userId, user.email);
      login = { userId, email: user.email };
    }
    await forgetDesigns(owner, customerId);
    await forgetConcepts(owner, customerId);
    await forgetTastings(owner, customerId);
    await forgetMenus(owner, customerId);
    await forgetEventPeople(owner, customerId, login);
    await forgetPlanDrafts(owner, customerId);
    await forgetReviews(owner, customerId);
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "status",
      action: "customer.personal_details_removed",
      entity: "customer",
      entityId: customerId.toHexString(),
    });
  });
  await removeFilesOf({ ...owner, ownerKind: "customer", ownerId: customerId });
}

// ---------------------------------------------------------------------------------------------
// The owner's changes to people (ADM-02.a, ADM-02.b, SEC-11)
// ---------------------------------------------------------------------------------------------

type OwnerContext = BusinessContext & { userId: Types.ObjectId };

/** The audit log names the record, not the new values: those are personal and must be removable. */
const auditPerson = (owner: OwnerContext, entity: "customer" | "vendor", id: Types.ObjectId, action: string) =>
  recordAudit(owner, {
    actorUserId: owner.userId,
    actorRole: "owner",
    category: "status",
    action: `${entity}.${action}`,
    entity,
    entityId: id.toHexString(),
  });

export async function saveCustomerByOwner(owner: OwnerContext, input: CustomerRecordInput): Promise<string> {
  return withTransaction(async () => {
    const { id, userId } = await saveCustomerRecord(owner, input);
    if (userId) {
      await User.updateOne(
        { _id: userId, businessId: owner.businessId, role: "customer" },
        { $set: { name: cleanText(input.name), phone: input.phone, locale: input.locale } },
      );
    }
    await auditPerson(owner, "customer", id, input.id ? "changed_by_owner" : "added_by_owner");
    return id.toHexString();
  });
}

export async function saveVendorByOwner(owner: OwnerContext, input: VendorRecordInput): Promise<string> {
  return withTransaction(async () => {
    const { id, userId } = await saveVendorRecord(owner, input);
    if (userId) {
      await User.updateOne(
        { _id: userId, businessId: owner.businessId, role: "vendor" },
        { $set: { name: cleanText(input.contactPerson), phone: input.phone } },
      );
    }
    await auditPerson(owner, "vendor", id, input.id ? "changed_by_owner" : "added_by_owner");
    return id.toHexString();
  });
}

/** Blocks a customer and signs them out everywhere at once, or lets them in again (SEC-11). */
export async function setCustomerBlockedByOwner(
  owner: OwnerContext,
  customerId: Types.ObjectId,
  reason: string | null,
): Promise<void> {
  const blocked = reason === null ? null : { at: new Date(), reason: cleanText(reason, { maxLength: 500 }) };
  await withTransaction(async () => {
    const { userId } = await setCustomerBlocked(owner, customerId, blocked);
    if (userId) await setUserBlocked(owner, userId, blocked);
    await recordAudit(owner, {
      actorUserId: owner.userId,
      actorRole: "owner",
      category: "block",
      action: blocked ? "customer.blocked" : "customer.unblocked",
      entity: "customer",
      entityId: customerId.toHexString(),
    });
  });
  await removeFilesOf({ ...owner, ownerKind: "customer", ownerId: customerId });
}
