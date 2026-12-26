import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, toLocalDate } from "@/core/dates";
import { withTransaction } from "@/lib/db/transaction";
import type { BusinessContext } from "@/lib/db/scoped";
import { Notification } from "@/modules/notifications/model";
import { AuditLog } from "@/modules/system/model";
import { createOwner } from "@/modules/users/service";
import { Vendor, VendorAvailability, VendorPortfolioItem, VendorRateCard } from "@/modules/vendors/model";
import {
  findDayClashes,
  getServiceRequest,
  getVendorFigures,
  listMarkedDays,
  listVendorRates,
  listWaitingVendors,
} from "@/modules/vendors/queries";
import { daysForm, rateDecision, rateForm, servicesDecision } from "@/modules/vendors/schema";
import {
  decideRate,
  decideServices,
  markAssignmentDays,
  releaseAssignmentDays,
  requestServices,
  setAvailability,
  submitRate,
  withdrawRate,
} from "@/modules/vendors/service";
import { clearAccounts, outbox, registerVendor, setupBusiness, setVendorStatus } from "../setup/auth";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const MODELS = [VendorRateCard, VendorAvailability, VendorPortfolioItem, AuditLog];
let ctx: BusinessContext;
let owner: BusinessContext & { userId: Types.ObjectId };

beforeAll(async () => {
  ctx = await setupBusiness();
  await Promise.all(MODELS.map((m) => m.init()));
});
beforeEach(async () => {
  await clearAccounts();
  for (const m of MODELS) await m.collection.deleteMany({});
  const userId = await createOwner(ctx, { name: "Owner", email: "owner@example.com", password: "owner password 1" });
  owner = { ...ctx, userId };
});

async function vendor() {
  const account = await registerVendor(ctx);
  await setVendorStatus(account.userId, "approved");
  await Notification.collection.deleteMany({});
  outbox.length = 0;
  const row = (await Vendor.findOne({ userId: account.userId }).lean())!;
  return { ...ctx, userId: account.userId, vendorId: row._id, email: account.email };
}
const rate = (over: object = {}) =>
  rateForm.parse({
    supersedesId: "", serviceKey: "flower-decoration", title: "Stage of 20 feet", unit: "FIXED", ratePaise: 12_000_00,
    notes: "", ...over,
  });
const decide = (id: string, to: "approved" | "rejected", reason = "") =>
  decideRate(owner, rateDecision.parse({ id, to, reason }));
const told = async (userId: Types.ObjectId) =>
  (await Notification.find({ recipientUserId: userId }).sort({ createdAt: 1, _id: 1 }).lean()).map((n) => n.type);

describe("rate card (VEN-04)", () => {
  it("waits for the owner, who is told once for a batch, and then the vendor is told", async () => {
    const self = await vendor();
    const first = await submitRate(self, rate());
    await submitRate(self, rate({ title: "Car", unit: "PER_UNIT", ratePaise: 2_500_00 }));
    expect(await told(owner.userId)).toEqual(["ratesSent"]);
    expect(await listWaitingVendors(ctx)).toMatchObject([{ businessName: "Test Flowers", rates: 2, photos: 0, services: false }]);
    await decide(first, "approved");
    expect(await told(self.userId)).toEqual(["rateApproved"]);
    expect((await listVendorRates(ctx, self.vendorId)).map((r) => [r.title, r.status])).toEqual([
      ["Stage of 20 feet", "approved"],
      ["Car", "pending"],
    ]);
    expect((await AuditLog.findOne({ action: "vendor.rate_approved" }).lean())?.actorUserId).toEqual(owner.userId);
  });

  it("keeps the approved rate in force until its change is approved", async () => {
    const self = await vendor();
    const old = await submitRate(self, rate());
    await decide(old, "approved");
    const change = await submitRate(self, rate({ supersedesId: old, ratePaise: 14_000_00 }));
    expect(await listVendorRates(ctx, self.vendorId)).toMatchObject([
      { id: old, status: "approved", ratePaise: 12_000_00, changeWaiting: true },
      { id: change, status: "pending", ratePaise: 14_000_00, replaces: { ratePaise: 12_000_00 } },
    ]);
    await expect(submitRate(self, rate({ supersedesId: old }))).rejects.toMatchObject({ code: "DUPLICATE" });

    await expect(decide(change, "rejected", " ")).rejects.toMatchObject({ code: "VALIDATION" });
    await decide(change, "rejected", "Too high");
    expect((await listVendorRates(ctx, self.vendorId)).map((r) => [r.status, r.reason])).toEqual([
      ["approved", null],
      ["rejected", "Too high"],
    ]);
    expect(outbox.at(-1)).toMatchObject({ to: self.email });
    expect(outbox.at(-1)!.text).toContain("Too high");

    const again = await submitRate(self, rate({ supersedesId: old, ratePaise: 13_000_00 }));
    await decide(again, "approved");
    await withdrawRate(self, new Types.ObjectId(change));
    expect((await listVendorRates(ctx, self.vendorId)).map((r) => [r.id, r.status])).toEqual([[again, "approved"]]);
    expect((await VendorRateCard.findById(old).lean())?.status).toBe("replaced");
    await expect(decide(again, "rejected", "x")).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  });

  it("refuses a service the vendor does not offer, a missing amount and taking back an approved rate", async () => {
    const self = await vendor();
    await expect(submitRate(self, rate({ serviceKey: "catering" }))).rejects.toMatchObject({
      fieldErrors: { serviceKey: "vendor.rates.notYourService" },
    });
    for (const ratePaise of [null, 0, -5, 1.5, 1e15]) {
      expect(rateForm.safeParse({ ...rate(), ratePaise }).success, String(ratePaise)).toBe(false);
    }
    const id = await submitRate(self, rate());
    await decide(id, "approved");
    await expect(withdrawRate(self, new Types.ObjectId(id))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await getVendorFigures(ctx, self.vendorId)).rates).toEqual({ approved: 1, waiting: 0, rejected: 0 });
  });
});

describe("change of services (VEN-04)", () => {
  const answer = async (self: { vendorId: Types.ObjectId }, to: "approved" | "rejected", requestedAt: string, reason = "") =>
    decideServices(owner, servicesDecision.parse({ vendorId: self.vendorId.toHexString(), requestedAt, to, reason }));
  const services = async (id: Types.ObjectId) => (await Vendor.findById(id).lean())!.serviceKeys;

  it("counts once approved, and only the request the owner was looking at", async () => {
    const self = await vendor();
    await expect(requestServices(self, ["flower-decoration"])).rejects.toMatchObject({ messageKey: "vendor.services.same" });
    await requestServices(self, ["flower-decoration", "lighting"]);
    const seen = (await getServiceRequest(ctx, self.vendorId))!;
    expect(await services(self.vendorId)).toEqual(["flower-decoration"]);
    await new Promise((r) => setTimeout(r, 5));
    await requestServices(self, ["lighting"]);
    expect(await told(owner.userId)).toEqual(["servicesSent"]);
    await expect(answer(self, "approved", seen.requestedAt)).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    const now = (await getServiceRequest(ctx, self.vendorId))!;
    await answer(self, "approved", now.requestedAt);
    expect(await services(self.vendorId)).toEqual(["lighting"]);
    expect(await getServiceRequest(ctx, self.vendorId)).toBeNull();
    expect(await told(self.userId)).toEqual(["servicesApproved"]);
  });

  it("keeps the services and shows the reason when it is rejected", async () => {
    const self = await vendor();
    await requestServices(self, ["catering"]);
    const { requestedAt } = (await getServiceRequest(ctx, self.vendorId))!;
    await answer(self, "rejected", requestedAt, "We have enough caterers");
    expect(await services(self.vendorId)).toEqual(["flower-decoration"]);
    expect(await getServiceRequest(ctx, self.vendorId)).toMatchObject({ status: "rejected", reason: "We have enough caterers" });
    expect(await listWaitingVendors(ctx)).toEqual([]);
  });
});

describe("calendar (VEN-05)", () => {
  const today = toLocalDate();
  const day = (n: number) => addDays(today, n);
  const mark = (self: Parameters<typeof setAvailability>[0], from: string, to: string, state: string | null) =>
    setAvailability(self, daysForm.parse({ from, to, state }));
  const days = async (id: Types.ObjectId) =>
    (await listMarkedDays(ctx, id, today, day(800))).map((d) => [d.date, d.state, d.fromWork]);

  it("marks, changes and clears days; refuses the past, two years ahead and long ranges", async () => {
    const self = await vendor();
    await mark(self, day(1), day(3), "blocked");
    await mark(self, day(3), day(4), "available");
    await mark(self, day(1), day(1), null);
    await mark(self, day(9), day(9), null);
    expect(await days(self.vendorId)).toEqual([
      [day(2), "blocked", false],
      [day(3), "available", false],
      [day(4), "available", false],
    ]);
    expect(await VendorAvailability.countDocuments({ date: day(9) })).toBe(0);
    await expect(mark(self, day(-1), today, "busy")).rejects.toMatchObject({ messageKey: "vendor.calendar.past" });
    await expect(mark(self, day(730), day(731), "busy")).rejects.toMatchObject({ messageKey: "vendor.calendar.tooFar" });
    expect(daysForm.safeParse({ from: day(1), to: day(93), state: "busy" }).success).toBe(false);
    expect(daysForm.safeParse({ from: day(1), to: day(92), state: "busy" }).success).toBe(true);
    expect(daysForm.safeParse({ from: day(2), to: day(1), state: "busy" }).success).toBe(false);
  });

  it("work makes days busy, warns about clashes, and gives the days back when it is taken away", async () => {
    const self = await vendor();
    await mark(self, day(5), day(5), "blocked");
    await mark(self, day(6), day(6), "available");
    const [a, b] = [new Types.ObjectId(), new Types.ObjectId()];
    const work = (assignmentId: Types.ObjectId, ...dates: string[]) =>
      markAssignmentDays(ctx, { vendorId: self.vendorId, assignmentId, dates });

    expect(await findDayClashes(ctx, self.vendorId, [day(5), day(6), day(7)])).toEqual([{ date: day(5), reason: "blocked" }]);
    expect(await work(a, day(5), day(6))).toEqual([{ date: day(5), reason: "blocked" }]);
    expect(await work(a, day(5), day(6)), "the same work is no clash with itself").toEqual([{ date: day(5), reason: "blocked" }]);
    expect(await work(b, day(6))).toEqual([{ date: day(6), reason: "otherWork" }]);
    expect(await findDayClashes(ctx, self.vendorId, [day(6)], a)).toEqual([{ date: day(6), reason: "otherWork" }]);
    expect(await days(self.vendorId)).toEqual([[day(5), "busy", true], [day(6), "busy", true]]);
    expect(await mark(self, day(6), day(6), "blocked")).toEqual({ daysWithWork: [day(6)] });
    expect((await days(self.vendorId))[1]).toEqual([day(6), "busy", true]);

    await work(b, day(8)); // moved to another date
    await releaseAssignmentDays(ctx, a);
    expect(await days(self.vendorId)).toEqual([
      [day(5), "blocked", false],
      [day(6), "blocked", false],
      [day(8), "busy", true],
    ]);
  });

  it("two pieces of work at once both stay on the day", async () => {
    const self = await vendor();
    // Several new days, because the race is only there while a day has no row yet; alone and inside a transaction.
    for (let n = 3; n < 23; n++) {
      const mark = () => markAssignmentDays(ctx, { vendorId: self.vendorId, assignmentId: new Types.ObjectId(), dates: [day(n)] });
      await Promise.all([1, 2, 3, 4].map(() => (n % 2 ? mark() : withTransaction(mark))));
      expect((await VendorAvailability.findOne({ date: day(n) }).lean())!.assignmentIds, day(n)).toHaveLength(4);
    }
  });
});
