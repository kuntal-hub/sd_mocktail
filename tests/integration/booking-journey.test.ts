import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, toLocalDate } from "@/core/dates";
import { fromRupees as rs } from "@/core/money";
import { newRequestKey } from "@/core/money-form";
import type { ServiceKey } from "@/core/service-types";
import { workKey } from "@/modules/assignments/constants";
import { TrackerUpdate, VendorAssignment } from "@/modules/assignments/model";
import { getMyWork, getWorkFigures, listBookingWork, listMyWork } from "@/modules/assignments/queries";
import {
  answerRequest,
  approveCompletion,
  asVendor,
  cancelAssignment,
  decideQuote,
  forVendor,
  moveOwnWork,
  reportProgress,
  submitQuote,
} from "@/modules/assignments/service";
import { checkDate, dayWarnings, listBlockedDays } from "@/modules/bookings/availability";
import { runDailyJob } from "@/modules/bookings/daily";
import { Booking, BookingSnapshot, StatusHistory } from "@/modules/bookings/model";
import { getCaseMoney } from "@/modules/bookings/money";
import { getCase, getMyBooking } from "@/modules/bookings/queries";
import { askToCancel, blockDays, correctStatus, openDay, openEnquiry } from "@/modules/bookings/service";
import { advanceStage, cancelCase, completeCase, confirmWithoutAdvance, declineCancellation } from "@/modules/bookings/stages";
import { Settings } from "@/modules/business/model";
import { ServicePricingRule } from "@/modules/catalog/model";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { EmailLog, Notification } from "@/modules/notifications/model";
import { Payment } from "@/modules/payments/model";
import { voidPayment } from "@/modules/payments/service";
import { QuotationRevision } from "@/modules/quotations/model";
import { startDraft } from "@/modules/quotations/service";
import { ShareLink } from "@/modules/shares/model";
import { createShareLink } from "@/modules/shares/service";
import { createOwner, deleteCustomerAccount } from "@/modules/users/service";
import { Vendor, VendorAvailability } from "@/modules/vendors/model";
import { clearAccounts } from "../setup/auth";
import {
  accept,
  ask,
  caseOf,
  clearBookings,
  EVENT_DAY,
  newCustomer,
  newVendor,
  ownerCase,
  pay,
  price,
  quickQuote,
  sendQuotation,
  type TestCustomer,
  type TestVendor,
  work,
  workRow,
} from "../setup/bookings";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let owner: TestOwner;
let mandap: string;
let me: TestCustomer;
/** what a vendor is asked for: the first service of the booking */
let need: ServiceKey;

beforeAll(async () => {
  owner = await setupCatalogue();
  mandap = await serviceId("mandap");
});
beforeEach(async () => {
  await clearAccounts();
  await clearBookings();
  owner = { ...owner, userId: await createOwner(owner, { name: "Owner", email: "owner@example.com", password: "owner password 1" }) };
  await ServicePricingRule.collection.deleteMany({});
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "20000" }), vendorRate: "12000" })));
  me = await newCustomer(owner);
});

const told = async (who: { userId: Types.ObjectId }) =>
  (await Notification.find({ recipientUserId: who.userId }).sort({ createdAt: 1, _id: 1 }).lean()).map((n) => n.type);
const status = async (id: string) => (await caseOf(id)).status;
const at = async (id: string) => ({ id, version: (await caseOf(id)).version });
const path = async (id: string) => (await StatusHistory.find({ bookingId: id }).sort({ at: 1, _id: 1 }).lean()).map((h) => h.to);

async function vendorsFor(booking: string, ...names: string[]): Promise<TestVendor[]> {
  need = workKey((await caseOf(booking)).services[0]!.key);
  const vendors: TestVendor[] = [];
  for (const name of names) vendors.push(await newVendor(owner, [need], name));
  return vendors;
}
async function quoted(vendor: TestVendor, rupees: number) {
  await answerRequest(asVendor(vendor), { ...(await work(vendor)), accept: true });
  await submitQuote(asVendor(vendor), { ...(await work(vendor)), ...price(rupees) });
}
const approve = async (vendor: TestVendor, rupees: number) =>
  decideQuote(owner, { ...(await work(vendor)), decision: "approve", expectedPaise: rs(rupees) });

/** A booking that waits for its advance of 6,000 out of 20,000. */
async function agreed(date = EVENT_DAY): Promise<string> {
  const booking = await ownerCase(owner, me, date);
  await accept(me, await sendQuotation(owner, booking, mandap));
  return booking;
}
/** A confirmed booking whose one vendor has the job for 9,000. */
async function withVendor(date = EVENT_DAY): Promise<{ booking: string; vendor: TestVendor }> {
  const booking = await agreed(date);
  const vendor = (await vendorsFor(booking, "A"))[0]!;
  await ask(owner, booking, [vendor], [need]);
  await quoted(vendor, 9_000);
  await approve(vendor, 9_000);
  await pay(owner, booking, "6000");
  return { booking, vendor };
}

describe("J-01, from a quick quote to the vendor's last step", () => {
  it("goes all the way, and tells each person what concerns them", async () => {
    const booking = await quickQuote(me);
    expect(await status(booking)).toBe("ENQUIRY_SUBMITTED");
    await openEnquiry(owner, (await caseOf(booking)).enquiryId.toHexString());
    const [a, b] = (await vendorsFor(booking, "Asha Flowers", "Bijoy Flowers")) as [TestVendor, TestVendor];
    await ask(owner, booking, [a, b], [need]);
    expect(await status(booking)).toBe("VENDOR_QUOTE_REQUESTED");
    await expect(ask(owner, booking, [a], [need])).rejects.toMatchObject({ fieldErrors: { vendorIds: "assignment.errors.alreadyAsked" } });

    await quoted(a, 11_000);
    expect(await status(booking)).toBe("VENDOR_QUOTE_RECEIVED");
    await answerRequest(asVendor(b), { ...(await work(b)), accept: false, reason: "Another wedding that day" });

    await decideQuote(owner, { ...(await work(a)), decision: "revise", note: "Can you do 10,000?" });
    await expect(approve(a, 11_000)).rejects.toMatchObject({ messageKey: "assignment.errors.waitForNew" });
    await submitQuote(asVendor(a), { ...(await work(a)), ...price(10_000) });

    const quotation = await sendQuotation(owner, booking, mandap);
    expect(await listBookingWork(owner, { id: booking, eventDate: EVENT_DAY })).toMatchObject([
      {
        vendorName: "Asha Flowers",
        status: "quote_submitted",
        sellingPaise: rs(20_000),
        quotes: [{ amountPaise: rs(10_000) }, { amountPaise: rs(11_000) }],
      },
      { vendorName: "Bijoy Flowers", status: "rejected", rejectReason: "Another wedding that day" },
    ]);
    await expect(approve(a, 11_000), "not a price the owner did not see").rejects.toMatchObject({ code: "CONFLICT" });
    await approve(a, 10_000);
    expect(await workRow(a)).toMatchObject({ status: "quote_approved", agreedCostPaise: rs(10_000) });

    await accept(me, quotation);
    expect(await status(booking)).toBe("AWAITING_ADVANCE");
    expect(await pay(owner, booking, "6000")).toEqual({ confirmed: true });
    expect(await status(booking)).toBe("VENDOR_ASSIGNED");
    expect((await workRow(a)).status).toBe("assigned");
    expect(await VendorAvailability.countDocuments({ vendorId: a.vendorId, date: EVENT_DAY, "assignmentIds.0": { $exists: true } })).toBe(1);

    for (const to of ["preparing", "in_progress"] as const) await moveOwnWork(a, { ...(await work(a)), to });
    expect(await status(booking)).toBe("IN_PROGRESS");
    const report = { id: (await work(a)).id, note: "", photoAssetId: "" };
    await reportProgress(a, { ...report, step: "decoration_completed" });
    await reportProgress(a, { ...report, step: "decoration_completed" }); // a second tap
    await reportProgress(a, { ...report, step: "progress_note", note: "SECRET-NOTE for the owner" });
    await moveOwnWork(a, { ...(await work(a)), to: "completed" });
    expect((await getMyWork(a, report.id))!.updates.map((u) => u.step)).toEqual([
      "vendor_arrived",
      "decoration_completed",
      "progress_note",
      "event_completed",
    ]);

    const mine = (await getMyBooking(me, booking))!;
    expect(mine.progress.map((p) => p.step)).toEqual(["vendor_arrived", "decoration_completed"]);
    expect(mine).toMatchObject({ agreedPaise: rs(20_000), receivedPaise: rs(6_000) });
    expect(JSON.stringify(mine)).not.toContain("SECRET-NOTE");

    await approveCompletion(owner, await work(a));
    await completeCase(owner, await at(booking));
    expect(await path(booking)).toEqual([
      "ENQUIRY_SUBMITTED",
      "UNDER_REVIEW",
      "VENDOR_QUOTE_REQUESTED",
      "VENDOR_QUOTE_RECEIVED",
      "QUOTATION_PREPARED",
      "QUOTATION_SENT",
      "AWAITING_ADVANCE",
      "CONFIRMED",
      "VENDOR_ASSIGNED",
      "PREPARATION",
      "IN_PROGRESS",
      "COMPLETED",
    ]);
    expect(await told(me)).toEqual([
      "enquirySubmitted",
      "quotationReady",
      "advanceReceived",
      "bookingConfirmed",
      "teamReady",
      "eventProgress",
      "eventProgress",
      "eventCompleted",
    ]);
    expect(await told(a)).toEqual(expect.arrayContaining(["newAssignment", "priceRevisionAsked", "quoteApproved", "jobConfirmed"]));
    expect(await told(b)).toContain("newAssignment");
    expect(await getCaseMoney(owner, booking)).toMatchObject({
      agreedPaise: rs(20_000),
      receivedPaise: rs(6_000),
      vendorCostPaise: rs(10_000),
      leftPaise: rs(10_000),
      costsMissing: false,
    });
  });

  it("the owner may prepare a quotation while a vendor has not answered (D-211)", async () => {
    const booking = await ownerCase(owner, me);
    const vendors = await vendorsFor(booking, "A");
    await ask(owner, booking, vendors, [need]);
    await startDraft(owner, { bookingId: booking, changeRequestId: "" });
    await sendQuotation(owner, booking, mandap);
    expect((await getCase(owner, booking))!.status).toBe("QUOTATION_SENT");
  });
});

describe("removing a person's details (SEC-12)", () => {
  it("takes the name and phone out of quotations and stops their links; the figures stay", async () => {
    const id = await ownerCase(owner, me);
    const quotation = await sendQuotation(owner, id, mandap);
    await accept(me, quotation);
    await createShareLink(owner, { kind: "quotation", resourceId: new Types.ObjectId(quotation), days: 30 });
    expect((await QuotationRevision.findById(quotation).lean())!.document!.customer.name).not.toBe("Deleted customer");
    await deleteCustomerAccount(owner, me.customerId);
    const after = (await QuotationRevision.findById(quotation).lean())!;
    expect(after.document!.customer).toEqual({ name: "Deleted customer", phone: "", email: "" });
    expect(after.document!.totals.totalPaise).toBe(rs(20_000));
    expect(JSON.stringify(await BookingSnapshot.findOne({ bookingId: id }).lean())).not.toContain('"customer"');
    expect(await ShareLink.countDocuments({ resourceId: quotation })).toBe(0);
  });
});

describe("payments (7.8)", () => {
  it("counts a double tap once and confirms only when the advance is there", async () => {
    const booking = await agreed();
    const key = newRequestKey();
    const results = await Promise.allSettled([pay(owner, booking, "2000", {}, key), pay(owner, booking, "2000", {}, key)]);
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    await pay(owner, booking, "2000", {}, key);
    expect(await Payment.countDocuments()).toBe(1);
    expect(await status(booking)).toBe("AWAITING_ADVANCE");
    expect(await getCaseMoney(owner, booking)).toMatchObject({ receivedPaise: rs(2000), advanceLeftPaise: rs(4000), outstandingPaise: rs(18_000) });
    expect(await pay(owner, booking, "4000")).toEqual({ confirmed: true });
    expect(await status(booking)).toBe("CONFIRMED");
    const numbers = (await Payment.find().sort({ _id: 1 }).lean()).map((p) => p.receiptNumber);
    expect(new Set(numbers).size).toBe(2);
    expect(numbers[0]).toMatch(/^SD-RC-/);
  });

  it("asks before too much money or a reference that was used before", async () => {
    const booking = await agreed();
    await expect(pay(owner, booking, "20001")).rejects.toMatchObject({ fieldErrors: { overpaymentOk: "money.errors.overpayment" } });
    await pay(owner, booking, "500", { method: "upi", reference: "UPI 123-456" });
    const again = { method: "upi", reference: "upi123456" };
    await expect(pay(owner, booking, "500", again)).rejects.toMatchObject({ fieldErrors: { sameReferenceOk: "money.errors.sameReference" } });
    await pay(owner, booking, "500", { ...again, sameReferenceOk: true });
    await expect(pay(owner, booking, "10", { paidOn: addDays(toLocalDate(), 1) })).rejects.toMatchObject({ code: "VALIDATION" });
    const unpriced = await ownerCase(owner, me);
    await expect(pay(owner, unpriced, "10")).rejects.toMatchObject({ messageKey: "money.errors.noAgreedPrice" });
  });

  it("a void payment stays, no longer counts and cannot be changed or removed (PAY-08)", async () => {
    const booking = await agreed();
    await pay(owner, booking, "500");
    const row = (await Payment.findOne().lean())!;
    const id = row._id.toHexString();
    await voidPayment(owner, { id, reason: "Typed twice" });
    await expect(voidPayment(owner, { id, reason: "Again" })).rejects.toMatchObject({ messageKey: "money.errors.alreadyVoid" });
    expect(await getCaseMoney(owner, booking)).toMatchObject({ receivedPaise: 0 });
    expect(await Payment.findById(id).lean()).toMatchObject({ status: "void", voidReason: "Typed twice", amountPaise: rs(500) });
    await expect(Payment.deleteOne({ _id: id })).rejects.toThrow("never delete");
    await Payment.updateOne({ _id: id }, { $set: { amountPaise: 1 } }).catch(() => {});
    expect((await Payment.findById(id).lean())!.amountPaise).toBe(rs(500));
  });

  it("the owner may confirm without the advance, with a reason in the history", async () => {
    const booking = await agreed();
    await confirmWithoutAdvance(owner, { ...(await at(booking)), reason: "Family friend" });
    expect(await status(booking)).toBe("CONFIRMED");
    expect((await StatusHistory.findOne({ bookingId: booking, to: "CONFIRMED" }).lean())!.note).toContain("Family friend");
  });
});

describe("vendors (WF-07, WF-08)", () => {
  it("the agreed cost never changes, and nobody else can answer", async () => {
    const booking = await ownerCase(owner, me);
    const [a, b] = (await vendorsFor(booking, "A", "B")) as [TestVendor, TestVendor];
    await ask(owner, booking, [a], [need]);
    const mine = await work(a);
    for (const step of [
      () => answerRequest(asVendor(b), { ...mine, accept: true }),
      () => submitQuote(asVendor(b), { ...mine, ...price(1) }),
      () => moveOwnWork(b, { ...mine, to: "completed" }),
      () => reportProgress(b, { id: mine.id, step: "vendor_arrived", note: "", photoAssetId: "" }),
    ]) {
      await expect(step()).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    expect(await getMyWork(b, mine.id)).toBeNull();
    expect((await listMyWork(b)).open).toEqual([]);
    await expect(answerRequest(forVendor(owner), { ...mine, accept: true })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await quoted(a, 9_000);
    await approve(a, 9_000);
    const late = await work(a);
    await expect(submitQuote(asVendor(a), { ...late, ...price(15_000) })).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await expect(approve(a, 9_000), "approved once").rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    expect((await getMyWork(a, mine.id))!.agreedCostPaise).toBe(rs(9_000));
  });

  it("two answers at once: one counts, the other is told", async () => {
    const booking = await ownerCase(owner, me);
    const a = (await vendorsFor(booking, "A"))[0]!;
    await ask(owner, booking, [a], [need]);
    const w = await work(a);
    const both = await Promise.allSettled([
      answerRequest(asVendor(a), { ...w, accept: true }),
      answerRequest(asVendor(a), { ...w, accept: false, reason: "No" }),
    ]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(both.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: expect.stringMatching(/CONFLICT|ILLEGAL_TRANSITION/) } });
  });

  it("the owner writes down the answer of a vendor without a login", async () => {
    const booking = await ownerCase(owner, me);
    const a = (await vendorsFor(booking, "A"))[0]!;
    await Vendor.collection.updateOne({ _id: a.vendorId }, { $unset: { userId: "" } });
    await ask(owner, booking, [a], [need]);
    await answerRequest(forVendor(owner), { ...(await work(a)), accept: true });
    await submitQuote(forVendor(owner), { ...(await work(a)), ...price(7_500) });
    expect(await workRow(a)).toMatchObject({ status: "quote_submitted", quotes: [{ amountPaise: rs(7_500) }] });
    expect(await told(owner)).not.toContain("vendorAnswered");
  });

  it("shows the first name only, and the phone after confirmation with permission (VEN-08)", async () => {
    const booking = await ownerCase(owner, me);
    const a = (await vendorsFor(booking, "A"))[0]!;
    await ask(owner, booking, [a], [need]);
    const { id } = await work(a);
    const allow = (allowCustomerPhone: boolean) => VendorAssignment.updateOne({ _id: id }, { $set: { allowCustomerPhone } });
    await allow(true);
    await quoted(a, 9_000);
    await approve(a, 9_000);
    expect(await getMyWork(a, id)).toMatchObject({ customer: "Test", customerPhone: null });
    await accept(me, await sendQuotation(owner, booking, mandap));
    await pay(owner, booking, "6000");
    expect((await getMyWork(a, id))!.customerPhone?.replace(/\D/g, "")).toMatch(/9830012345$/);
    await allow(false);
    expect((await getMyWork(a, id))!.customerPhone).toBeNull();
    expect(await getWorkFigures(a)).toMatchObject({ waiting: 0, answered: 1, accepted: 1, completed: 0 });
  });

  it("a cancelled request frees the day and tells the vendor why", async () => {
    const { vendor } = await withVendor();
    await cancelAssignment(owner, { ...(await work(vendor)), reason: "We found someone nearer" });
    expect(await workRow(vendor)).toMatchObject({ status: "cancelled", cancelReason: "We found someone nearer" });
    expect(await VendorAvailability.countDocuments({ vendorId: vendor.vendorId, "assignmentIds.0": { $exists: true } })).toBe(0);
    expect(await told(vendor)).toContain("assignmentCancelled");
  });
});

describe("reports from the place (VEN-09)", () => {
  it("keeps new words for a step that is known, and refuses what does not belong", async () => {
    const { booking, vendor } = await withVendor();
    const say = async (step: "vendor_arrived" | "decoration_completed" | "catering_ready" | "event_completed", note = "") =>
      reportProgress(vendor, { id: (await work(vendor)).id, step, note, photoAssetId: "" });
    await say("decoration_completed", "Gate first");
    await say("decoration_completed", "Gate first"); // a second tap
    await say("decoration_completed", "Stage too");
    expect((await TrackerUpdate.find().sort({ _id: 1 }).lean()).map((u) => [u.step, u.note])).toEqual([
      ["decoration_completed", "Gate first"],
      ["progress_note", "Stage too"],
    ]);
    for (const step of ["catering_ready", "event_completed"] as const) await expect(say(step)).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    for (const to of ["preparing", "in_progress", "completed"] as const) await moveOwnWork(vendor, { ...(await work(vendor)), to });
    await expect(say("decoration_completed", "Too late")).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    expect((await getMyBooking(me, booking))!.progress.map((p) => p.step)).toEqual(["decoration_completed", "vendor_arrived"]);
  });

  it("two taps on asking a vendor make one request", async () => {
    const booking = await agreed();
    const vendor = (await vendorsFor(booking, "A"))[0]!;
    const taps = await Promise.allSettled([ask(owner, booking, [vendor], [need]), ask(owner, booking, [vendor], [need])]);
    expect(taps.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    expect(await VendorAssignment.countDocuments()).toBe(1);
  });
});

describe("cancelling (D-038)", () => {
  it("money that arrives at the same moment is not forgotten", async () => {
    const booking = await agreed();
    const now = await at(booking);
    const cancel = () => cancelCase(owner, { ...now, chargePaise: 0, reason: "x", note: "" });
    const [paid, cancelled] = await Promise.allSettled([pay(owner, booking, "1000"), cancel()]);
    // Either the payment was first and the old screen is refused, or the booking was cancelled first and takes no payment.
    expect([paid.status, cancelled.status].sort()).toEqual(["fulfilled", "rejected"]);
    if (paid.status === "fulfilled") expect(await status(booking)).toBe("AWAITING_ADVANCE");
    else expect(await Payment.countDocuments()).toBe(0);
  });

  it("a request nobody answered ends with the event", async () => {
    const { booking, vendor } = await withVendor();
    for (const to of ["preparing", "in_progress"] as const) await moveOwnWork(vendor, { ...(await work(vendor)), to });
    await Booking.updateOne(
      { _id: booking },
      { $set: { cancellation: { status: "requested", requestedAt: new Date(), requestedBy: "customer", reason: "x", chargePaise: null, decidedAt: null, decidedBy: null, note: null } } },
    );
    await completeCase(owner, await at(booking));
    expect((await getMyBooking(me, booking))!.cancellation).toMatchObject({ status: "declined" });
  });

  it("waits for the owner, frees the vendors and leaves the refund open", async () => {
    const { booking, vendor } = await withVendor();
    await askToCancel(me, { bookingId: booking, reason: "PRIVATE family reason" });
    expect(await status(booking)).toBe("VENDOR_ASSIGNED");
    const now = await at(booking);
    await expect(cancelCase(owner, { ...now, chargePaise: rs(20_001), reason: "x", note: "" })).rejects.toMatchObject({ code: "VALIDATION" });
    await cancelCase(owner, { ...now, chargePaise: rs(2_000), reason: "They asked", note: "Sorry to hear that" });
    expect((await path(booking)).slice(-2)).toEqual(["CANCELLED", "REFUND_PENDING"]);
    expect(await getCaseMoney(owner, booking)).toMatchObject({ cancelled: true, agreedPaise: rs(2_000), outstandingPaise: -rs(4_000) });
    const row = await workRow(vendor);
    expect(row.status).toBe("cancelled");
    expect(JSON.stringify(await getMyWork(vendor, row._id.toHexString()))).not.toContain("PRIVATE");
    expect((await getMyBooking(me, booking))!.cancellation).toMatchObject({ status: "approved", chargePaise: rs(2_000) });
  });

  it("can be declined, and then the booking goes on", async () => {
    const booking = await agreed();
    await askToCancel(me, { bookingId: booking, reason: "Changed our mind" });
    await declineCancellation(owner, { ...(await at(booking)), note: "Everything is bought already" });
    expect(await status(booking)).toBe("AWAITING_ADVANCE");
    expect(await told(me)).toContain("cancellationDeclined");
    expect((await getMyBooking(me, booking))!.cancellation).toMatchObject({ status: "declined", note: "Everything is bought already" });
  });

  it("belongs to the customer of the booking alone", async () => {
    const booking = await agreed();
    const other = await newCustomer(owner);
    await expect(askToCancel(other, { bookingId: booking, reason: "x" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await getMyBooking(other, booking)).toBeNull();
  });
});

describe("illegal moves (§15.2)", () => {
  it("are refused and leave no trace", async () => {
    const booking = await ownerCase(owner, me);
    const before = await path(booking);
    const now = await at(booking);
    for (const step of [
      () => advanceStage(owner, { ...now, to: "PREPARATION" }),
      () => advanceStage(owner, { ...now, to: "IN_PROGRESS" }),
      () => completeCase(owner, now),
      () => confirmWithoutAdvance(owner, { ...now, reason: "x" }),
      () => declineCancellation(owner, { ...now, note: "x" }),
    ]) {
      await expect(step()).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    }
    await expect(correctStatus(owner, { ...now, to: "CANCELLED", reason: "x" })).rejects.toMatchObject({ fieldErrors: { to: "booking.errors.useCancel" } });
    expect(await path(booking)).toEqual(before);
    expect((await caseOf(booking)).version).toBe(now.version);
  });

  it("an old screen changes nothing", async () => {
    const booking = await agreed();
    const old = { id: booking, version: 0 };
    await expect(confirmWithoutAdvance(owner, { ...old, reason: "x" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(cancelCase(owner, { ...old, chargePaise: 0, reason: "x", note: "" })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("dates and capacity (IMP-12, BME-05)", () => {
  it("a closed day asks, and only the owner reads why", async () => {
    const closed = addDays(EVENT_DAY, 2);
    await blockDays(owner, { from: closed, to: addDays(closed, 1), reason: "Family wedding" });
    await blockDays(owner, { from: closed, to: closed, reason: "Durga Puja" });
    const days = await listBlockedDays(owner);
    expect(days).toMatchObject([
      { date: closed, reason: "Durga Puja" },
      { date: addDays(closed, 1), reason: "Family wedding" },
    ]);
    expect(await checkDate(owner, closed)).toBe("ask");
    expect(await dayWarnings(owner, closed)).toEqual(["You closed this day: Durga Puja."]);
    await openDay(owner, days[0]!.id);
    expect(await checkDate(owner, closed)).toBe("open");
    await blockDays(owner, { from: closed, to: closed, reason: "" });
    expect(await checkDate(owner, closed)).toBe("ask");
  });

  it("a full day asks, a near one is too soon", async () => {
    const set = (rules: object) => Settings.updateOne({ businessId: owner.businessId }, { $set: rules });
    await set({ maxEventsPerDay: 1, minNoticeDays: 3 });
    try {
      const booking = await agreed();
      expect(await checkDate(owner, EVENT_DAY), "not confirmed yet").toBe("open");
      await pay(owner, booking, "6000");
      expect(await checkDate(owner, EVENT_DAY)).toBe("ask");
      expect(await dayWarnings(owner, EVENT_DAY)).toEqual(["1 other event is confirmed for this day, and you take at most 1."]);
      expect(await dayWarnings(owner, EVENT_DAY, booking)).toEqual([]);
      expect(await checkDate(owner, addDays(toLocalDate(), 2))).toBe("too_soon");
      expect(await checkDate(owner, addDays(toLocalDate(), -1))).toBe("past");
      expect(await checkDate(owner, "2027-02-31")).toBe("past");
    } finally {
      await set({ maxEventsPerDay: null });
    }
  });
});

describe("the daily job (7.13)", () => {
  it("expires, reminds and retries, and does nothing the second time", async () => {
    const { vendor } = await withVendor(addDays(toLocalDate(), 6));
    const old = await sendQuotation(owner, await ownerCase(owner, me), mandap);
    await QuotationRevision.collection.updateOne({ _id: new Types.ObjectId(old) }, { $set: { validUntil: addDays(toLocalDate(), -1) } });
    await EmailLog.updateOne({ type: "quotationReady" }, { $set: { status: "failed" } });

    expect(await runDailyJob(owner)).toEqual({ expired: 1, reminders: 1, started: 0, emailsRetried: 1, linksRemoved: 0, failed: [] });
    expect(await runDailyJob(owner)).toEqual({ expired: 0, reminders: 0, started: 0, emailsRetried: 0, linksRemoved: 0, failed: [] });
    const reminders = async (who: TestCustomer | TestVendor, type: string) => (await told(who)).filter((t) => t === type).length;
    expect(await reminders(me, "eventReminder")).toBe(1);
    expect(await reminders(vendor, "jobReminder")).toBe(1);

    const dayBefore = new Date(`${addDays(toLocalDate(), 5)}T06:00:00Z`);
    await Promise.all([runDailyJob(owner, dayBefore), runDailyJob(owner, dayBefore)]);
    expect(await reminders(me, "eventReminder"), "once for the day before, though two runs met").toBe(2);
  });

  it("starts the event on its day", async () => {
    const day = addDays(toLocalDate(), 6);
    const booking = await agreed(day);
    await Booking.updateOne({ _id: booking }, { $set: { "services.0.fulfilment": "in_house" } });
    await pay(owner, booking, "6000");
    expect(await status(booking)).toBe("VENDOR_ASSIGNED");
    // The run of the day itself was missed.
    expect(await runDailyJob(owner, new Date(`${addDays(day, 1)}T06:00:00Z`))).toMatchObject({ started: 1, failed: [] });
    expect((await path(booking)).slice(-2)).toEqual(["PREPARATION", "IN_PROGRESS"]);
    expect(await TrackerUpdate.countDocuments()).toBe(0);
  });
});
