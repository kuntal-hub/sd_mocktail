import { Types } from "mongoose";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { BusinessContext } from "@/lib/db/scoped";
import { Customer } from "@/modules/customers/model";
import { getCustomerRecord, listCustomers } from "@/modules/customers/queries";
import { customerRecord } from "@/modules/customers/schema";
import { Notification } from "@/modules/notifications/model";
import { AuditLog } from "@/modules/system/model";
import { Session, User } from "@/modules/users/model";
import { saveCustomerByOwner, saveVendorByOwner, setCustomerBlockedByOwner } from "@/modules/users/service";
import { Vendor } from "@/modules/vendors/model";
import { getVendorRecord, listVendors } from "@/modules/vendors/queries";
import { vendorDecision, vendorRecord } from "@/modules/vendors/schema";
import { decideVendor } from "@/modules/vendors/service";
import { clearAccounts, headersFor, outbox, registerCustomer, registerVendor, setupBusiness, uniqueEmail } from "../setup/auth";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let ctx: BusinessContext;
let owner: BusinessContext & { userId: Types.ObjectId };
beforeAll(async () => {
  ctx = await setupBusiness();
  owner = { ...ctx, userId: new Types.ObjectId() };
});
afterEach(clearAccounts);

const customer = (over: object = {}) =>
  customerRecord.parse({
    id: "", name: "Rina Das", phone: "98300 11111", email: "", locale: "bn", ownerNotes: "", version: 0, ...over,
  });
const vendor = (over: object = {}) =>
  vendorRecord.parse({
    id: "", businessName: "Alo Lights", contactPerson: "Alok Pal", phone: "9830022222", email: "",
    serviceKeys: ["lighting"], areaNotes: "", ownerNotes: "", version: 0, ...over,
  });
const listed = async (q: string) =>
  (await listCustomers(ctx, { q, view: "all", page: 1 })).items.map((c) => c.name);

describe("customers (ADM-02.a)", () => {
  it("adds one that the person takes over when they register with the same email", async () => {
    const email = uniqueEmail("rina");
    const id = await saveCustomerByOwner(owner, customer({ email, ownerNotes: "Prefers calls" }));
    const account = await registerCustomer(ctx, email);
    const record = (await getCustomerRecord(ctx, id))!;
    expect(record).toMatchObject({ registered: true, source: "owner", ownerNotes: "Prefers calls" });
    expect((await Customer.findOne({ userId: account.userId }).lean())!._id.toHexString()).toBe(id);
  });

  it("refuses an email that another customer has, and an old copy of the form", async () => {
    const email = uniqueEmail("rina");
    const id = await saveCustomerByOwner(owner, customer({ email }));
    await expect(saveCustomerByOwner(owner, customer({ email }))).rejects.toMatchObject({
      fieldErrors: { email: "validation.emailTaken" },
    });
    await saveCustomerByOwner(owner, customer({ id, email, name: "Rina Sen" }));
    await expect(saveCustomerByOwner(owner, customer({ id, email, name: "Old" }))).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await getCustomerRecord(ctx, id))!.name).toBe("Rina Sen");
  });

  it("never changes the address someone signs in with", async () => {
    const account = await registerCustomer(ctx);
    const row = (await Customer.findOne({ userId: account.userId }).lean())!;
    await saveCustomerByOwner(owner, customer({ id: row._id.toHexString(), email: "other@example.com", version: row.version }));
    expect((await getCustomerRecord(ctx, row._id.toHexString()))!.email).toBe(account.email);
    expect(await User.findById(account.userId).lean()).toMatchObject({ email: account.email, name: "Rina Das", locale: "bn" });
  });

  it("finds people by surname, phone and email, and treats symbols as text", async () => {
    await saveCustomerByOwner(owner, customer({ email: "rina.das@example.com" }));
    await saveCustomerByOwner(owner, customer({ name: "মিতা রায়", phone: "9831199999" }));
    expect(await listed("das")).toEqual(["Rina Das"]);
    expect(await listed("+91 98300 11")).toEqual(["Rina Das"]);
    expect(await listed("RINA.DAS@")).toEqual(["Rina Das"]);
    expect(await listed("রায়")).toEqual(["মিতা রায়"]);
    expect(await listed(".*")).toEqual([]);
    expect(await listed("ina")).toEqual([]);
  });

  it("signs a blocked customer out at once and lets them in again later (SEC-11)", async () => {
    const account = await registerCustomer(ctx);
    const id = (await Customer.findOne({ userId: account.userId }).lean())!._id;
    await headersFor(account.email);
    await setCustomerBlockedByOwner(owner, id, "Abusive calls");
    expect(await Session.countDocuments({ userId: account.userId })).toBe(0);
    await expect(headersFor(account.email)).rejects.toThrow();
    expect(await getCustomerRecord(ctx, id.toHexString())).toMatchObject({ blockedReason: "Abusive calls" });
    expect((await listCustomers(ctx, { q: "", view: "blocked", page: 1 })).items).toHaveLength(1);
    await setCustomerBlockedByOwner(owner, id, null);
    await headersFor(account.email);
  });

  it("keeps personal values out of the audit log, so they can really be removed", async () => {
    await saveCustomerByOwner(owner, customer({ name: "Unusual Name", email: "unusual@example.com" }));
    const log = JSON.stringify(await AuditLog.find({ entity: "customer" }).lean());
    expect(log).toContain("customer.added_by_owner");
    expect(log).not.toMatch(/unusual|11111/i);
  });
});

describe("vendors (ADM-02.b, VEN-01)", () => {
  const decide = (id: string, from: string, to: string, reason = "") =>
    decideVendor(owner, vendorDecision.parse({ id, from, to, reason }));
  const statusOf = async (id: string) => (await getVendorRecord(ctx, id))!.status;

  it("approves a registered vendor and tells them", async () => {
    const account = await registerVendor(ctx);
    const id = (await Vendor.findOne({ userId: account.userId }).lean())!._id.toHexString();
    outbox.length = 0;
    await decide(id, "pending", "approved");
    expect(await statusOf(id)).toBe("approved");
    expect(outbox.map((m) => [m.to, m.subject])).toEqual([[account.email, "You are approved as a vendor"]]);
    expect(await Notification.countDocuments({ recipientUserId: account.userId })).toBe(1);
  });

  it("needs a reason to reject or suspend, and passes it on", async () => {
    const account = await registerVendor(ctx);
    const id = (await Vendor.findOne({ userId: account.userId }).lean())!._id.toHexString();
    await expect(decide(id, "pending", "rejected", "  ")).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await statusOf(id)).toBe("pending");
    await decide(id, "pending", "rejected", "Outside our area");
    expect(outbox.at(-1)!.text).toContain("Outside our area");
    expect((await getVendorRecord(ctx, id))!.statusReason).toBe("Outside our area");
    await decide(id, "rejected", "approved");
    expect((await getVendorRecord(ctx, id))!.statusReason).toBeNull();
  });

  it("refuses impossible steps and decisions about an outdated status", async () => {
    const id = await saveVendorByOwner(owner, vendor());
    expect(await statusOf(id)).toBe("approved");
    await expect(decide(id, "approved", "rejected", "x")).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await expect(decide(id, "pending", "rejected", "x")).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    expect(await statusOf(id)).toBe("approved");
  });

  it("links an approved vendor who registers later, without asking the owner again", async () => {
    const [ownerUser] = await User.create([
      { businessId: ctx.businessId, name: "Owner", email: "owner@example.com", emailVerified: true, role: "owner" },
    ]);
    const email = uniqueEmail("alo");
    const id = await saveVendorByOwner(owner, vendor({ email }));
    await registerVendor(ctx, email);
    expect(await getVendorRecord(ctx, id)).toMatchObject({ registered: true, status: "approved" });
    expect(await Notification.countDocuments({ recipientUserId: ownerUser!._id })).toBe(0);
  });

  it("filters by status and searches", async () => {
    await saveVendorByOwner(owner, vendor());
    await registerVendor(ctx);
    const names = async (q: string, status: "pending" | null) =>
      (await listVendors(ctx, { q, status, page: 1 })).items.map((v) => v.businessName);
    expect(await names("", "pending")).toEqual(["Test Flowers"]);
    expect(await names("lights", null)).toEqual(["Alo Lights"]);
    expect(await names("lights", "pending")).toEqual([]);
  });
});
