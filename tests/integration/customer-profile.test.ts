import { Types } from "mongoose";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BusinessContext } from "@/lib/db/scoped";
import { Customer } from "@/modules/customers/model";
import { getCustomerProfile } from "@/modules/customers/queries";
import { MAX_ADDRESSES, removeCustomerAddress, saveCustomerAddress } from "@/modules/customers/service";
import { EmailLog, Notification } from "@/modules/notifications/model";
import { Account, Session, User } from "@/modules/users/model";
import { deleteCustomerAccount, requestAccountDeletion, updateOwnCustomerDetails } from "@/modules/users/service";
import { clearAccounts, headersFor, registerCustomer, setupBusiness } from "../setup/auth";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let ctx: BusinessContext;
let self: BusinessContext & { userId: Types.ObjectId; customerId: Types.ObjectId; name: string };
let email: string;

const address = { id: "", label: "Home", line1: "1 Lake Road", line2: "", area: "", city: "Kolkata", pin: "700029", isDefault: false };

beforeAll(async () => {
  ctx = await setupBusiness();
  await Notification.init();
});

beforeEach(async () => {
  const account = await registerCustomer(ctx);
  email = account.email;
  const row = (await Customer.findOne({ userId: account.userId }).lean())!;
  self = { ...ctx, userId: account.userId, customerId: row._id, name: row.name };
});

afterEach(async () => {
  await clearAccounts();
  await Notification.collection.deleteMany({});
});

const profile = () => getCustomerProfile(ctx, self.customerId);

describe("details", () => {
  it("changes the login and the profile together, and refuses an old copy", async () => {
    const { version } = await profile();
    const input = { name: "Ananya Roy", phone: "+919830099999", locale: "bn" as const, version };
    await updateOwnCustomerDetails(self, input);
    expect(await profile()).toMatchObject({ name: "Ananya Roy", locale: "bn", version: version + 1 });
    expect(await User.findById(self.userId).lean()).toMatchObject({ name: "Ananya Roy", locale: "bn" });

    await expect(updateOwnCustomerDetails(self, { ...input, name: "Late" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await User.findById(self.userId).lean())!.name).toBe("Ananya Roy");
  });
});

describe("addresses", () => {
  it("always keeps exactly one default", async () => {
    await saveCustomerAddress(self, self.customerId, address);
    await saveCustomerAddress(self, self.customerId, { ...address, label: "Hall", isDefault: true });
    let list = (await profile()).addresses;
    expect(list.map((a) => [a.label, a.isDefault])).toEqual([["Home", false], ["Hall", true]]);
    await removeCustomerAddress(self, self.customerId, list[1]!.id);
    list = (await profile()).addresses;
    expect(list.map((a) => [a.label, a.isDefault])).toEqual([["Home", true]]);
  });

  it("stops at the limit and does not find another person's address", async () => {
    for (let i = 0; i < MAX_ADDRESSES; i++) await saveCustomerAddress(self, self.customerId, address);
    await expect(saveCustomerAddress(self, self.customerId, address)).rejects.toMatchObject({ code: "QUOTA_EXCEEDED" });
    await expect(
      saveCustomerAddress(self, self.customerId, { ...address, id: new Types.ObjectId().toHexString() }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("deletion (SEC-12)", () => {
  it("tells the owner once per request", async () => {
    const [owner] = await User.create([
      { businessId: ctx.businessId, name: "Owner", email: "owner@example.com", emailVerified: true, role: "owner" },
    ]);
    await requestAccountDeletion(self, true);
    await requestAccountDeletion(self, true);
    expect(await Notification.countDocuments({ recipientUserId: owner!._id, type: "deletionRequest" })).toBe(1);
    expect((await profile()).deletionRequestedAt).not.toBeNull();
    await requestAccountDeletion(self, false);
    expect((await profile()).deletionRequestedAt).toBeNull();
  });

  it("removes the login and every personal detail but keeps the record", async () => {
    await headersFor(email);
    await saveCustomerAddress(self, self.customerId, address);
    await deleteCustomerAccount({ ...ctx, userId: new Types.ObjectId() }, self.customerId);

    expect(await User.countDocuments({ _id: self.userId })).toBe(0);
    expect(await Session.countDocuments({ userId: self.userId })).toBe(0);
    expect(await Account.countDocuments({ userId: self.userId })).toBe(0);
    expect(await EmailLog.countDocuments({ to: email })).toBe(0);
    const row = (await Customer.findById(self.customerId).lean())!;
    expect(row).toMatchObject({ userId: null, email: null, phone: null, addresses: [] });
    expect(JSON.stringify(row)).not.toContain("Test Customer");
    await expect(headersFor(email)).rejects.toThrow();
  });
});
