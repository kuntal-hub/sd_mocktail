import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, toLocalDate } from "@/core/dates";
import { newRequestKey } from "@/core/money-form";
import type { NotificationType } from "@/core/notifications";
import { Booking } from "@/modules/bookings/model";
import { runDailyJob } from "@/modules/bookings/daily";
import { getCaseMoney } from "@/modules/bookings/money";
import { getTastingToKeep } from "@/modules/bookings/tasting-kept";
import { cancelCase } from "@/modules/bookings/stages";
import { Settings } from "@/modules/business/model";
import { ServicePricingRule } from "@/modules/catalog/model";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { MenuItem } from "@/modules/food/model";
import { Notification } from "@/modules/notifications/model";
import { Payment } from "@/modules/payments/model";
import { getMyMoney } from "@/modules/payments/queries";
import { recordRefund, voidPayment } from "@/modules/payments/service";
import { answerQuotation } from "@/modules/quotations/service";
import * as tastingActions from "@/modules/tastings/actions";
import { TastingRequest } from "@/modules/tastings/model";
import { countNewTastings, getTastingTerms, listMyTastings, listTastings, tastingDayAnswer } from "@/modules/tastings/queries";
import { tastingAnswer, tastingForm, tastingPaid } from "@/modules/tastings/schema";
import { acceptTasting, answerTasting, askAnotherTime, cancelTasting, completeTasting, declineTasting, recordTastingCharge, requestTasting } from "@/modules/tastings/service";
import { createOwner } from "@/modules/users/service";
import { Vendor, VendorAvailability } from "@/modules/vendors/model";
import { clearAccounts, headersFor } from "../setup/auth";
import { accept, caseOf, clearBookings, newCustomer, newVendor, ownerCase, pay, sendQuotation, type TestCustomer } from "../setup/bookings";
import { forbiddenIn } from "../setup/forbidden";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

/** §14.9 and D-037: asking for a food tasting, the answer, the reminder, and its charge in the accounts. */
const state = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({
  headers: async () => state.headers,
  cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }),
}));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), refresh: () => {}, updateTag: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
const CHARGE = 50_000;
const today = toLocalDate();
const tomorrow = addDays(today, 1);
let owner: TestOwner;
let me: TestCustomer;
let mandap: string;

beforeAll(async () => {
  owner = await setupCatalogue();
  mandap = await serviceId("mandap");
  await ServicePricingRule.deleteMany({ serviceId: mandap });
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "10000" }) })));
  await TastingRequest.init();
});
beforeEach(async () => {
  await clearAccounts();
  await clearBookings();
  await TastingRequest.collection.deleteMany({});
  await Notification.collection.deleteMany({});
  owner = { ...owner, userId: await createOwner(owner, OWNER) };
  me = await newCustomer(owner);
  state.headers = new Headers();
  await setting(CHARGE, false);
});

const setting = (defaultChargePaise: number | null, deductFromFinalBill: boolean) =>
  Settings.collection.updateOne({ businessId: owner.businessId }, { $set: { tasting: { defaultChargePaise, deductFromFinalBill } } });
const wish = (over: object = {}) => tastingForm.parse({ bookingId: "", vendorId: "", date: tomorrow, time: "11:00", participants: "2", menuItemIds: [], note: "", ...over });
const latest = async () => (await TastingRequest.findOne({ customerId: me.customerId }).sort({ _id: -1 }).lean())!;
const ref = async () => {
  const row = await latest();
  return { id: row._id.toHexString(), version: row.version };
};
const say = async (over: object = {}) => answerTasting(owner, tastingAnswer.parse({ ...(await ref()), date: tomorrow, time: "11:00", charge: CHARGE, note: "", ...over }));
const charge = async (bookingId: string, over: object = {}, key: string = newRequestKey()) =>
  recordTastingCharge(owner, key, tastingPaid.parse({ ...(await ref()), bookingId, amount: CHARGE, paidOn: today, method: "cash", reference: "", sameReferenceOk: false, ...over }));
const ask = (over: object = {}) => requestTasting(me, newRequestKey(), wish(over));
/** Asked for, agreed and paid. */
async function paidTasting(bookingId: string): Promise<void> {
  await ask({ bookingId });
  await say();
  await charge(bookingId);
}
const told = async (type: NotificationType) => Notification.countDocuments({ type });

describe("asking for a tasting", () => {
  it("keeps what they asked for, once, and tells the owner", async () => {
    const booking = await ownerCase(owner, me);
    const dish = (await MenuItem.findOne({ active: true, available: true }).lean())!;
    const key = newRequestKey();
    const input = wish({ bookingId: booking, menuItemIds: [dish._id.toHexString()], note: "No nuts" });
    await requestTasting(me, key, input);
    await requestTasting(me, key, input);
    const [mine, ...others] = await listMyTastings(me);
    expect(others).toEqual([]);
    expect(mine).toMatchObject({ status: "requested", date: tomorrow, time: "11:00", participants: 2, note: "No nuts", chargePaise: CHARGE, deducted: false, kitchen: null, booking: { id: booking } });
    expect(mine!.dishes).toEqual([{ en: dish.nameEn, bn: dish.nameBn }]);
    expect(await countNewTastings(owner)).toBe(1);
    expect(await told("tastingRequested")).toBe(1);
    expect(forbiddenIn(await listMyTastings(me))).toEqual([]);
  });

  it("refuses a day that is over, a booking of someone else, a caterer nobody can see and a fourth request", async () => {
    await expect(ask({ date: today })).rejects.toMatchObject({ fieldErrors: { date: "tasting.errors.date" } });
    const other = await newCustomer(owner);
    await expect(ask({ bookingId: await ownerCase(owner, other) })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const hidden = await newVendor(owner, ["catering"], "Hidden Kitchen");
    await expect(ask({ vendorId: hidden.vendorId.toHexString() })).rejects.toMatchObject({ code: "VALIDATION" });
    for (let i = 0; i < 3; i++) await ask();
    await expect(ask()).rejects.toMatchObject({ messageKey: "tasting.errors.tooMany" });
  });

  it("says what is known about a day, without a reason", async () => {
    expect(await tastingDayAnswer(me, "", tomorrow)).toBe("free");
    expect(await tastingDayAnswer(me, "", today)).toBe("past");
    const caterer = await newVendor(owner, ["catering"], "Seen Kitchen");
    const id = caterer.vendorId.toHexString();
    await VendorAvailability.create({ businessId: owner.businessId, vendorId: caterer.vendorId, date: tomorrow, manualState: "busy" });
    // Not on the website: nothing is told about them.
    expect(await tastingDayAnswer(me, id, tomorrow)).toBe("ask");
    await Vendor.collection.updateOne({ _id: caterer.vendorId }, { $set: { "publicProfile.published": true } });
    expect(await tastingDayAnswer(me, id, tomorrow)).toBe("taken");
    expect(await tastingDayAnswer(me, id, addDays(tomorrow, 1))).toBe("ask");
  });

  it("states no charge while the owner has not set one", async () => {
    await setting(null, true);
    expect(await getTastingTerms(me)).toEqual({ chargePaise: null, deducted: true });
    await ask();
    expect(await say()).toBe("proposed");
  });
});

describe("the answer", () => {
  it("is agreed at once for their own time and the charge they know", async () => {
    await ask();
    expect(await say({ note: "Come to Howrah" })).toBe("approved");
    expect((await listMyTastings(me))[0]).toMatchObject({ status: "approved", answer: "Come to Howrah", proposed: null });
    expect(await told("tastingApproved")).toBe(1);
  });

  it("waits for their yes when the time or the charge is another one", async () => {
    await ask();
    const day = addDays(tomorrow, 2);
    expect(await say({ date: day, time: "17:00", charge: 70_000 })).toBe("proposed");
    expect((await listMyTastings(me))[0]).toMatchObject({ status: "proposed", date: tomorrow, proposed: { date: day, time: "17:00" }, chargePaise: 70_000 });
    await expect(completeTasting(owner, await ref())).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await acceptTasting(me, await ref());
    expect(await latest()).toMatchObject({ status: "approved", date: day, time: "17:00", proposed: null, agreedChargePaise: 70_000 });
    expect(await told("tastingAccepted")).toBe(1);
    // The same charge again needs no second yes.
    expect(await say({ date: day, time: "17:00", charge: 70_000 })).toBe("approved");
  });

  it("goes back to the owner when they want another time", async () => {
    await ask();
    await say({ time: "17:00" });
    const day = addDays(tomorrow, 4);
    await askAnotherTime(me, { ...(await ref()), date: day, time: "12:00" });
    expect(await latest()).toMatchObject({ status: "requested", date: day, time: "12:00", proposed: null });
    await declineTasting(owner, { ...(await ref()), reason: "We are away" });
    expect((await listMyTastings(me))[0]).toMatchObject({ status: "declined", answer: "We are away" });
    await expect(acceptTasting(me, await ref())).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  });

  it("belongs to one customer, and an old screen changes nothing", async () => {
    await ask();
    await say({ time: "17:00" });
    const now = await ref();
    const other = await newCustomer(owner);
    for (const step of [acceptTasting, cancelTasting]) await expect(step(other, now)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(acceptTasting(me, { ...now, version: now.version - 1 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await listMyTastings(other)).toEqual([]);
    await cancelTasting(me, now);
    expect((await latest()).status).toBe("cancelled");
    expect(await told("tastingCancelled")).toBe(1);
  });

  it("warns the owner about the day and shows the caterer's own name only to them", async () => {
    const caterer = await newVendor(owner, ["catering"], "Real Name Catering");
    await Vendor.collection.updateOne({ _id: caterer.vendorId }, { $set: { publicProfile: { published: true, displayName: "Kitchen of Kolkata" } } });
    await VendorAvailability.create({ businessId: owner.businessId, vendorId: caterer.vendorId, date: tomorrow, manualState: "busy" });
    await ask({ vendorId: caterer.vendorId.toHexString() });
    expect((await listTastings(owner)).open[0]).toMatchObject({ vendor: { name: "Real Name Catering" }, warnings: ["The caterer is taken on this day."] });
    expect((await listMyTastings(me))[0]!.kitchen).toBe("Kitchen of Kolkata");
  });
});

describe("the reminder", () => {
  it("goes out once for each agreed time", async () => {
    await ask();
    await runDailyJob(owner);
    expect(await told("tastingReminder")).toBe(0); // nothing is agreed yet
    await say();
    await runDailyJob(owner);
    await runDailyJob(owner);
    expect(await told("tastingReminder")).toBe(1);
  });
});

describe("the charge", () => {
  it("comes on top of the bill when the setting is off, and does not hold the date", async () => {
    const booking = await ownerCase(owner, me);
    await paidTasting(booking);
    expect(await Payment.findOne({ kind: "tasting" }).lean()).toMatchObject({ amountPaise: CHARGE, status: "verified", receiptNumber: expect.stringMatching(/^SD-RC-/) });
    expect(await getCaseMoney(owner, booking)).toBeNull(); // no price yet
    await accept(me, await sendQuotation(owner, booking, mandap));
    // 10,000 for the event and 500 for the tasting, of which the 500 are paid.
    expect(await getCaseMoney(owner, booking)).toMatchObject({ agreedPaise: 1_050_000, feesPaise: CHARGE, receivedPaise: CHARGE, outstandingPaise: 1_000_000, advanceLeftPaise: 300_000 });
    expect(await getMyMoney(me, booking)).toMatchObject({ toPayPaise: 1_050_000, feesPaise: CHARGE, duePaise: 1_000_000 });
    // 30% of 10,000 is 3,000: 2,500 with the tasting would look like enough, but is not.
    expect(await pay(owner, booking, "2500")).toEqual({ confirmed: false });
    expect(await pay(owner, booking, "500")).toEqual({ confirmed: true });
  });

  it("counts towards the bill when the setting is on", async () => {
    await setting(CHARGE, true);
    const booking = await ownerCase(owner, me);
    await paidTasting(booking);
    await accept(me, await sendQuotation(owner, booking, mandap));
    expect(await getCaseMoney(owner, booking)).toMatchObject({ agreedPaise: 1_000_000, feesPaise: 0, receivedPaise: CHARGE, outstandingPaise: 950_000, advanceLeftPaise: 250_000 });
    expect(await pay(owner, booking, "2500")).toEqual({ confirmed: true });
  });

  it("is written once, for the agreed amount, on a booking of the same customer", async () => {
    const booking = await ownerCase(owner, me);
    await ask();
    await expect(charge(booking)).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" }); // nothing is agreed yet
    await say();
    await expect(charge(booking, { amount: CHARGE - 100 })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(charge(await ownerCase(owner, await newCustomer(owner)))).rejects.toMatchObject({ code: "NOT_FOUND" });
    const key = newRequestKey();
    const input = tastingPaid.parse({ ...(await ref()), bookingId: booking, amount: CHARGE, paidOn: today, method: "cash", reference: "", sameReferenceOk: false });
    await recordTastingCharge(owner, key, input);
    await recordTastingCharge(owner, key, input);
    expect(await Payment.countDocuments({})).toBe(1);
    expect((await caseOf(booking)).fees).toHaveLength(1);
    await expect(charge(booking)).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await expect(cancelTasting(me, await ref())).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await expect(say({ charge: 0 })).rejects.toMatchObject({ code: "VALIDATION" });
    expect((await listMyTastings(me))[0]!.paymentId).toMatch(/^[a-f0-9]{24}$/);
  });

  it("leaves the bill when its payment is made void, and the line stays readable", async () => {
    const booking = await ownerCase(owner, me);
    await paidTasting(booking);
    const payment = (await Payment.findOne({}).lean())!;
    await voidPayment(owner, { id: payment._id.toHexString(), reason: "Wrong booking" });
    expect((await latest()).paymentId).toBeNull();
    expect((await caseOf(booking)).fees).toEqual([expect.objectContaining({ amountPaise: CHARGE, voidedAt: expect.any(Date) })]);
    await accept(me, await sendQuotation(owner, booking, mandap));
    expect(await getCaseMoney(owner, booking)).toMatchObject({ agreedPaise: 1_000_000, feesPaise: 0, receivedPaise: 0 });
    await charge(booking);
    expect(await getCaseMoney(owner, booking)).toMatchObject({ agreedPaise: 1_050_000, feesPaise: CHARGE, outstandingPaise: 1_000_000 });
  });

  it.each([true, false])("is kept when the customer closes the request (counts towards the bill: %s)", async (deducted) => {
    await setting(CHARGE, deducted);
    const booking = await ownerCase(owner, me);
    await paidTasting(booking);
    const revisionId = await sendQuotation(owner, booking, mandap);
    await answerQuotation(me, { userId: me.userId, customerId: me.customerId }, { revisionId, action: "reject", text: "Too much", close: true });
    expect(await caseOf(booking)).toMatchObject({ status: "CANCELLED", cancellation: { chargePaise: CHARGE } });
    expect(await getCaseMoney(owner, booking)).toMatchObject({ cancelled: true, agreedPaise: CHARGE, receivedPaise: CHARGE, outstandingPaise: 0, leftPaise: CHARGE });
    expect(await getMyMoney(me, booking)).toMatchObject({ toPayPaise: CHARGE, duePaise: 0 });
  });

  it("can be given back when the owner closes a request that had no price", async () => {
    const booking = await ownerCase(owner, me);
    await paidTasting(booking);
    expect(await getTastingToKeep(owner, booking)).toBe(CHARGE);
    const close = async (chargePaise: number) => cancelCase(owner, { id: booking, version: (await caseOf(booking)).version, chargePaise, reason: "They moved away", note: "" });
    await expect(close(CHARGE + 1)).rejects.toMatchObject({ fieldErrors: { charge: "booking.errors.chargeTooHigh" } });
    await close(0);
    expect((await caseOf(booking)).status).toBe("REFUND_PENDING");
    await recordRefund(owner, newRequestKey(), { bookingId: booking, kind: "cancellation", paid: true, amount: CHARGE, paidOn: today, method: "cash", reference: "", reason: "Given back" });
    expect((await Booking.findById(booking).lean())!.status).toBe("REFUNDED");
  });
});

describe("who may do what", () => {
  const OWNER_ONLY = ["answerTastingAction", "declineTastingAction", "completeTastingAction", "recordTastingChargeAction"];
  const CUSTOMER_ONLY = ["checkTastingDayAction", "requestTastingAction", "acceptTastingAction", "askAnotherTimeAction", "cancelTastingAction"];

  it("knows every action", () => {
    expect(Object.keys(tastingActions).sort()).toEqual([...OWNER_ONLY, ...CUSTOMER_ONLY].sort());
  });

  // For another role an action does not exist; the tasting itself is there, so NOT_FOUND is about who asks.
  it("refuses everyone else before anything is read", async () => {
    await ask();
    const now = await ref();
    const day = { date: tomorrow, time: "11:00" };
    const run = async (names: string[]) => {
      const inputs: Record<string, unknown[]> = {
        answerTastingAction: [{ ...now, ...day, charge: 0, note: "" }],
        declineTastingAction: [{ ...now, reason: "x" }],
        completeTastingAction: [now],
        recordTastingChargeAction: [newRequestKey(), { ...now, bookingId: now.id, amount: CHARGE, paidOn: today, method: "cash", reference: "", sameReferenceOk: false }],
        checkTastingDayAction: [{ vendorId: "", date: tomorrow }],
        requestTastingAction: [newRequestKey(), { bookingId: "", vendorId: "", ...day, participants: "2", menuItemIds: [], note: "" }],
        acceptTastingAction: [now],
        askAnotherTimeAction: [{ ...now, ...day }],
        cancelTastingAction: [now],
      };
      const all = tastingActions as unknown as Record<string, (...input: unknown[]) => Promise<{ ok: boolean; error?: { code: string } }>>;
      return Promise.all(names.map(async (n) => (await all[n]!(...inputs[n]!)).error?.code));
    };
    expect(new Set(await run([...OWNER_ONLY, ...CUSTOMER_ONLY]))).toEqual(new Set(["UNAUTHENTICATED"]));
    state.headers = await headersFor(me.email);
    expect(new Set(await run(OWNER_ONLY))).toEqual(new Set(["NOT_FOUND"]));
    const vendor = await newVendor(owner, ["catering"]);
    state.headers = await headersFor(vendor.email);
    expect(new Set(await run([...OWNER_ONLY, ...CUSTOMER_ONLY]))).toEqual(new Set(["NOT_FOUND"]));
    expect(await latest()).toMatchObject({ status: "requested", version: now.version });
  });
});
