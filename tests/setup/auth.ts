import { randomBytes } from "node:crypto";
import type { Types } from "mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import type { EmailMessage } from "@/lib/email";
import { getAuth } from "@/lib/auth/server";
import { ensureBusiness } from "@/modules/business/service";
import { resetBusinessContextCache } from "@/modules/business/queries";
import { Customer } from "@/modules/customers/model";
import { EmailLog, Notification } from "@/modules/notifications/model";
import { RateLimit } from "@/modules/system/model";
import { Account, PendingRegistration, Session, User } from "@/modules/users/model";
import { completeRegistration, startRegistration } from "@/modules/users/service";
import { Vendor } from "@/modules/vendors/model";
import { mailAccount, outbox } from "./outbox";

export { mailAccount, outbox };

/**
 * Real accounts for tests. Files that use this also replace the mail provider:
 *   vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);
 */
export const PASSWORD = "correct horse 42";

const models = [User, Session, Account, PendingRegistration, Customer, Vendor, EmailLog, Notification, RateLimit];

export async function setupBusiness(): Promise<BusinessContext> {
  resetBusinessContextCache();
  const { businessId } = await ensureBusiness();
  await Promise.all(models.map((m) => m.init()));
  return { businessId };
}

export async function clearAccounts(): Promise<void> {
  outbox.length = 0;
  for (const m of models) await m.collection.deleteMany({});
  await User.db.collection("verifications").deleteMany({});
  await User.db.collection("twoFactors").deleteMany({});
}

export function lastCode(to: string): string {
  const mail: EmailMessage | undefined = outbox.filter((m) => m.to === to).at(-1);
  const code = /^\d{6}$/m.exec(mail?.text ?? "")?.[0];
  if (!code) throw new Error(`no code was emailed to ${to}`);
  return code;
}

export const uniqueEmail = (label: string) => `${label}-${randomBytes(4).toString("hex")}@example.com`;

export const customerData = (email: string) => ({
  name: "Test Customer",
  email,
  phone: "+919830012345",
  password: PASSWORD,
  consent: true,
});

export const vendorData = (email: string) => ({
  ...customerData(email),
  name: "Test Vendor",
  businessName: "Test Flowers",
  serviceKeys: ["flower-decoration" as const],
  areaNotes: "Kolkata",
});

export async function registerCustomer(ctx: BusinessContext, email = uniqueEmail("customer")) {
  const { token } = await startRegistration(ctx, { role: "customer", data: customerData(email) }, "en");
  return completeRegistration(ctx, token, lastCode(email));
}

export async function registerVendor(ctx: BusinessContext, email = uniqueEmail("vendor")) {
  const { token } = await startRegistration(ctx, { role: "vendor", data: vendorData(email) }, "en");
  return completeRegistration(ctx, token, lastCode(email));
}

export async function setVendorStatus(userId: Types.ObjectId, status: string): Promise<void> {
  await Vendor.collection.updateOne({ userId }, { $set: { status } });
}

/** Signs in through Better Auth and returns request headers carrying the real session cookie. */
export async function headersFor(email: string, password = PASSWORD): Promise<Headers> {
  const auth = await getAuth();
  const { headers } = await auth.api.signInEmail({ body: { email, password }, returnHeaders: true });
  const cookie = headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return new Headers({ cookie });
}
