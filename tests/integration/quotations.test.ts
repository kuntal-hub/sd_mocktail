import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, toLocalDate } from "@/core/dates";
import { fromRupees as rs } from "@/core/money";
import { newRequestKey } from "@/core/money-form";
import { Booking, BookingSnapshot, ChangeRequest, StatusHistory } from "@/modules/bookings/model";
import { findCaseChoices, getCase } from "@/modules/bookings/queries";
import { askForChange, declineChange } from "@/modules/bookings/service";
import { ServicePricingRule } from "@/modules/catalog/model";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { Customer } from "@/modules/customers/model";
import { Enquiry } from "@/modules/enquiries/model";
import { ownerEnquiryForm } from "@/modules/enquiries/schema";
import { recordEnquiry } from "@/modules/enquiries/service";
import { Notification } from "@/modules/notifications/model";
import { saveTax } from "@/modules/pricing/service";
import { taxInput } from "@/modules/pricing/schema";
import { getTaxForm } from "@/modules/pricing/admin-queries";
import { Quotation, QuotationRevision } from "@/modules/quotations/model";
import { getMyQuotation, getQuotation, listQuotations } from "@/modules/quotations/queries";
import type { QuoteInput } from "@/modules/quotations/schema";
import { type Answerer, answerQuotation, copyToBooking, discardDraft, expireQuotations, saveDraft, sendDraft, startDraft } from "@/modules/quotations/service";
import { User } from "@/modules/users/model";
import { createOwner } from "@/modules/users/service";
import { clearAccounts, registerCustomer } from "../setup/auth";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const EVENT_DAY = addDays(toLocalDate(), 60);
let owner: TestOwner;
let mandap: string;
let me: TestOwner & { customerId: Types.ObjectId };

beforeAll(async () => {
  owner = await setupCatalogue();
  mandap = await serviceId("mandap");
  await Promise.all([Booking, StatusHistory, Enquiry, Quotation, QuotationRevision, BookingSnapshot, ChangeRequest].map((m) => m.init()));
});
beforeEach(async () => {
  await clearAccounts();
  owner = { ...owner, userId: await createOwner(owner, { name: "Owner", email: "owner@example.com", password: "owner password 1" }) };
  for (const m of [Booking, StatusHistory, Enquiry, Quotation, QuotationRevision, BookingSnapshot, ChangeRequest, ServicePricingRule]) await m.collection.deleteMany({});
  const { userId } = await registerCustomer(owner);
  const customer = (await Customer.findOne({ userId }).lean())!;
  me = { ...owner, userId, customerId: customer._id };
  await priceMandap("20000", "12000");
});

async function priceMandap(price: string, vendorRate: string) {
  await ServicePricingRule.collection.deleteMany({});
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price }), vendorRate })));
}

async function newBooking(customerId = me.customerId): Promise<string> {
  const { eventTypes, categories } = await findCaseChoices(owner);
  return recordEnquiry(
    owner,
    ownerEnquiryForm.parse({
      customerId: customerId.toHexString(),
      name: "",
      phone: "",
      email: "",
      locale: "en",
      eventTypeId: eventTypes[0]!.id,
      date: EVENT_DAY,
      place: "Howrah",
      guests: "80",
      categoryIds: [categories[0]!.id],
      message: "",
      key: newRequestKey(),
    }),
  );
}

/** Starts the draft of a booking, fills it, and returns its id, version and price. */
async function prepare(bookingId: string, part: Partial<QuoteInput> = {}, changeRequestId = "") {
  const id = await startDraft(owner, { bookingId, changeRequestId });
  const row = (await getQuotation(owner, id))!;
  await saveDraft(owner, { revisionId: id, version: row.version, input: { ...row.input, services: [{ serviceId: mandap, ruleId: "", qty: null }], ...part } });
  const saved = (await getQuotation(owner, id))!;
  return { id, version: saved.version, total: saved.preview!.totals?.totalPaise ?? 0, saved };
}
async function send(bookingId: string, part: Partial<QuoteInput> = {}, changeRequestId = "") {
  const { id, version, total } = await prepare(bookingId, part, changeRequestId);
  await sendDraft(owner, { revisionId: id, version, expectedTotalPaise: total });
  return id;
}
const customer = (): Answerer => ({ userId: me.userId, customerId: me.customerId });
const statusOf = async (id: string) => (await Booking.findById(id).lean())!.status;

describe("preparing a quotation", () => {
  it("starts with what the enquiry says, once, also for a double tap", async () => {
    const booking = await newBooking();
    const start = () => startDraft(owner, { bookingId: booking, changeRequestId: "" });
    const id = await start();
    expect(await start()).toBe(id);
    const row = (await getQuotation(owner, id))!;
    expect(row).toMatchObject({ kind: "initial", status: "draft", input: { guests: 80, validDays: 7 } });
    expect(row.number).toMatch(/^SD-QT-/);
    expect(await statusOf(booking)).toBe("UNDER_REVIEW");
  });

  it("prices the choices with the owner's rates and shows cost and margin line by line", async () => {
    const { saved } = await prepare(await newBooking());
    expect(saved.preview).toMatchObject({
      ready: true,
      totals: { totalPaise: rs(20000) },
      advancePaise: rs(6000),
      knownCostPaise: rs(12000),
      costsComplete: true,
      margin: { marginPaise: rs(8000), marginBp: 4000 },
    });
    expect(await statusOf(saved.booking.id)).toBe("QUOTATION_PREPARED");
  });

  it("uses the owner's own price, an extra line and a discount", async () => {
    const booking = await newBooking();
    const { saved } = await prepare(booking);
    const line = saved.preview!.lines[0]!.id;
    await saveDraft(owner, {
      revisionId: saved.id,
      version: saved.version,
      input: {
        ...saved.input,
        overrides: [{ lineId: line, amountPaise: rs(18000), note: "Old customer" }],
        lines: [{ id: "a", nameEn: "Gate", nameBn: "", amountPaise: rs(2000), note: "" }],
        discount: { kind: "percent", valueBp: 1000, valuePaise: null, nameEn: "", nameBn: "" },
      },
    });
    const after = (await getQuotation(owner, saved.id))!.preview!;
    expect(after.totals).toEqual({ grossPaise: rs(20000), discountPaise: rs(2000), taxPaise: 0, totalPaise: rs(18000) });
    expect(after.costsComplete).toBe(false); // what the gate costs is not known
  });

  it("refuses to send while something has no price, and says so instead of using 0", async () => {
    const { id, version, saved } = await prepare(await newBooking(), { lines: [{ id: "a", nameEn: "Gate", nameBn: "", amountPaise: null, note: "" }] });
    expect(saved.preview!.ready).toBe(false);
    await expect(sendDraft(owner, { revisionId: id, version, expectedTotalPaise: rs(20000) })).rejects.toMatchObject({ code: "PRICE_MISSING" });
  });

  it("refuses to send a total the owner has not seen", async () => {
    const { id, version, total } = await prepare(await newBooking());
    await priceMandap("25000", "12000");
    await expect(sendDraft(owner, { revisionId: id, version, expectedTotalPaise: total })).rejects.toMatchObject({ code: "PRICE_CHANGED" });
    expect((await getQuotation(owner, id))!.status).toBe("draft");
  });

  it("copies to another booking with that booking's guests, and puts a draft away", async () => {
    const sent = await send(await newBooking());
    const other = await newBooking();
    await Booking.updateOne({ _id: other }, { $set: { guestCount: 45 } });
    const copy = await copyToBooking(owner, { revisionId: sent, bookingId: other });
    const row = (await getQuotation(owner, copy))!;
    expect(row).toMatchObject({ kind: "initial", input: { guests: 45, services: [{ serviceId: mandap }] } });
    await expect(copyToBooking(owner, { revisionId: sent, bookingId: other })).rejects.toMatchObject({ messageKey: "quotationOwner.errors.draftExists" });
    await discardDraft(owner, { revisionId: copy, version: row.version });
    expect((await listQuotations(owner, { q: "", view: "draft", page: 1 })).items).toEqual([]);
  });
});

describe("sending", () => {
  it("freezes the document, moves the booking and tells the customer once", async () => {
    const booking = await newBooking();
    const { id, version, total } = await prepare(booking);
    const go = () => sendDraft(owner, { revisionId: id, version, expectedTotalPaise: total });
    const results = await Promise.allSettled([go(), go()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await statusOf(booking)).toBe("QUOTATION_SENT");
    expect(await Notification.countDocuments({ type: "quotationReady" })).toBe(1);
    const row = (await QuotationRevision.findById(id).lean())!;
    expect(row).toMatchObject({ status: "sent", validUntil: addDays(toLocalDate(), 7), document: { totals: { totalPaise: rs(20000) }, duePaise: rs(14000) } });
    const mail = (await User.db.collection("emailLogs").find().toArray()).map((m) => JSON.stringify(m)).join();
    expect(mail).not.toMatch(/12000|12,000/);
  });

  it("gives the customer no cost, margin or note of the owner", async () => {
    const booking = await newBooking();
    await send(booking, { costs: [{ lineId: "x", paise: 77_777 }] });
    const mine = await getMyQuotation(me, booking);
    expect(mine).toMatchObject({ canAnswer: true, quotation: { status: "sent" } });
    expect(JSON.stringify(mine)).not.toMatch(/cost|margin|overrid|77777|1200000/i);
    expect(await getMyQuotation({ ...me, customerId: new Types.ObjectId() }, booking)).toBeNull();
  });
});

describe("the customer's answer", () => {
  it("accepting fixes the price; later rates and taxes change nothing (J-05)", async () => {
    const booking = await newBooking();
    const id = await send(booking);
    await answerQuotation(me, customer(), { revisionId: id, action: "accept" });
    await answerQuotation(me, customer(), { revisionId: id, action: "accept" }); // a second tap
    expect(await BookingSnapshot.countDocuments()).toBe(1);
    await priceMandap("99000", "50000");
    await saveTax(owner, taxInput.parse({ ...(await getTaxForm(owner)), enabled: true, rate: "18" }));
    try {
      const after = (await getCase(owner, booking))!;
      expect(after).toMatchObject({ status: "AWAITING_ADVANCE", agreedPaise: rs(20000), advanceRequiredPaise: rs(6000) });
      expect((await getMyQuotation(me, booking))!.quotation).toMatchObject({ status: "accepted", document: { totals: { totalPaise: rs(20000) } } });
      const snapshot = (await BookingSnapshot.findOne().lean())!;
      expect(snapshot).toMatchObject({ seq: 1, agreedPaise: rs(20000), costs: [{ paise: rs(12000) }] });
      await expect(BookingSnapshot.updateOne({ _id: snapshot._id }, { $set: { agreedPaise: 1 } })).rejects.toThrow();
      expect((await getQuotation(owner, id))!.document!.totals.totalPaise).toBe(rs(20000));
    } finally {
      await saveTax(owner, taxInput.parse({ ...(await getTaxForm(owner)), enabled: false }));
    }
  });

  it("asking for changes leads to a revision that shows what is different", async () => {
    const booking = await newBooking();
    const first = await send(booking);
    await answerQuotation(me, customer(), { revisionId: first, action: "request_changes", text: "Cheaper please" });
    expect(await statusOf(booking)).toBe("NEGOTIATION");
    expect(await Notification.countDocuments({ type: "changesRequested" })).toBe(1);
    const second = await send(booking, { discount: { kind: "fixed", valueBp: null, valuePaise: rs(1500), nameEn: "", nameBn: "" } });
    const shown = (await getMyQuotation(me, booking))!;
    expect(shown.quotation.id).toBe(second);
    expect(shown.quotation.number).toMatch(/-R2$/);
    expect(shown).toMatchObject({ totalBeforePaise: rs(20000), changes: [{ change: "added", afterPaise: -rs(1500) }] });
    expect(shown.history).toHaveLength(2);
    await expect(answerQuotation(me, customer(), { revisionId: first, action: "accept" })).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
  });

  it("rejecting keeps the booking open, or closes it when they want no other offer", async () => {
    const open = await newBooking();
    await answerQuotation(me, customer(), { revisionId: await send(open), action: "reject", text: "Too much", close: false });
    expect(await statusOf(open)).toBe("NEGOTIATION");
    const closed = await newBooking();
    await answerQuotation(me, customer(), { revisionId: await send(closed), action: "reject", text: "Another caterer", close: true });
    expect(await getCase(owner, closed)).toMatchObject({ status: "CANCELLED", cancellation: { reason: "Another caterer", chargePaise: 0 } });
  });

  it("an expired quotation cannot be accepted, only renewed (WF-04)", async () => {
    const booking = await newBooking();
    const id = await send(booking);
    await QuotationRevision.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { validUntil: addDays(toLocalDate(), -1) } });
    expect((await getMyQuotation(me, booking))!.quotation.status).toBe("expired");
    await expect(answerQuotation(me, customer(), { revisionId: id, action: "accept" })).rejects.toMatchObject({ messageKey: "workflow.errors.quotationExpired" });
    expect(await expireQuotations(owner)).toBe(1);
    expect(await expireQuotations(owner)).toBe(0);
    expect(await getMyQuotation(me, booking)).toMatchObject({ canAnswer: true, renewalAsked: false });
    await answerQuotation(me, customer(), { revisionId: id, action: "renew", text: "" });
    expect(await getMyQuotation(me, booking)).toMatchObject({ canAnswer: false, renewalAsked: true });
    await expect(answerQuotation(me, customer(), { revisionId: id, action: "renew", text: "" }), "asked once").rejects.toMatchObject({ code: "CONFLICT" });
    expect(await statusOf(booking)).toBe("NEGOTIATION");
    expect((await getQuotation(owner, await startDraft(owner, { bookingId: booking, changeRequestId: "" })))!.kind).toBe("renewal");
  });

  it("belongs to the customer alone", async () => {
    const id = await send(await newBooking());
    const stranger: Answerer = { userId: new Types.ObjectId(), customerId: new Types.ObjectId() };
    await expect(answerQuotation(me, stranger, { revisionId: id, action: "accept" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("can be written down by the owner for someone without an account", async () => {
    const booking = await newBooking();
    const id = await send(booking);
    await answerQuotation(owner, { userId: owner.userId, customerId: null }, { revisionId: id, action: "accept" });
    expect((await getQuotation(owner, id))!.answer).toMatchObject({ toldToOwner: true });
    expect(await Notification.countDocuments({ type: "newBooking" })).toBe(0);
    expect(await statusOf(booking)).toBe("AWAITING_ADVANCE");
  });
});

describe("changes after the agreement (IMP-07)", () => {
  it("changes the agreed price only when the customer accepts the change", async () => {
    const booking = await newBooking();
    await answerQuotation(me, customer(), { revisionId: await send(booking), action: "accept" });
    await askForChange(me, { source: "customer", userId: me.userId, customerId: me.customerId }, { bookingId: booking, kind: "guest_count", guests: 120, note: "More family" });
    const request = (await ChangeRequest.findOne().lean())!;
    // The number of guests comes from the wish, also when the draft was there before it was chosen.
    const early = await startDraft(owner, { bookingId: booking, changeRequestId: "" });
    expect(await startDraft(owner, { bookingId: booking, changeRequestId: request._id.toHexString() })).toBe(early);
    const ready = (await getQuotation(owner, early))!;
    expect(ready).toMatchObject({ asked: "More family (120 guests)", input: { guests: 120 } });
    await discardDraft(owner, { revisionId: early, version: ready.version });
    expect((await getQuotation(owner, await startDraft(owner, { bookingId: booking, changeRequestId: request._id.toHexString() })))!.input.guests).toBe(120);
    const change = await send(booking, { lines: [{ id: "a", nameEn: "Chairs", nameBn: "", amountPaise: rs(3000), note: "" }] }, request._id.toHexString());
    expect((await getQuotation(owner, change))!.kind).toBe("change_order");
    expect(await getCase(owner, booking)).toMatchObject({ status: "AWAITING_ADVANCE", agreedPaise: rs(20000) });
    await answerQuotation(me, customer(), { revisionId: change, action: "accept" });
    expect(await getCase(owner, booking)).toMatchObject({ status: "AWAITING_ADVANCE", agreedPaise: rs(23000), advanceRequiredPaise: rs(6000), guestCount: 120 });
    expect((await BookingSnapshot.find().sort({ seq: 1 }).lean()).map((s) => s.agreedPaise)).toEqual([rs(20000), rs(23000)]);
    expect((await ChangeRequest.findOne().lean())!.status).toBe("accepted");
  });

  it("a second offer for the same wish closes it too", async () => {
    const booking = await newBooking();
    await answerQuotation(me, customer(), { revisionId: await send(booking), action: "accept" });
    await askForChange(me, { source: "customer", userId: me.userId, customerId: me.customerId }, { bookingId: booking, kind: "other", guests: null, note: "Chairs" });
    const wish = (await ChangeRequest.findOne().lean())!._id.toHexString();
    const chairs = (rupees: number) => ({ lines: [{ id: "a", nameEn: "Chairs", nameBn: "", amountPaise: rs(rupees), note: "" }] });
    const first = await send(booking, chairs(3000), wish);
    await answerQuotation(me, customer(), { revisionId: first, action: "request_changes", text: "Too much" });
    expect((await ChangeRequest.findOne().lean())!.status).toBe("open");
    const second = await send(booking, chairs(2000));
    await answerQuotation(me, customer(), { revisionId: second, action: "accept" });
    expect((await ChangeRequest.findOne().lean())!.status).toBe("accepted");
    // The next change has nothing to do with the wish that is settled.
    await send(booking, chairs(2500));
    expect((await QuotationRevision.findOne().sort({ revisionNo: -1 }).lean())!.changeRequestId).toBeNull();
  });

  it("leaves everything as agreed when the owner or the customer says no", async () => {
    const booking = await newBooking();
    await answerQuotation(me, customer(), { revisionId: await send(booking), action: "accept" });
    const wish = { bookingId: booking, kind: "other" as const, guests: null, note: "Fireworks" };
    const asCustomer = { source: "customer" as const, userId: me.userId, customerId: me.customerId };
    await askForChange(me, asCustomer, wish);
    const id = (await ChangeRequest.findOne().lean())!._id.toHexString();
    await declineChange(owner, { id, answer: "Not allowed at this venue" });
    await expect(declineChange(owner, { id, answer: "Again" })).rejects.toMatchObject({ code: "CONFLICT" });
    const change = await send(booking, { lines: [{ id: "a", nameEn: "Lights", nameBn: "", amountPaise: rs(500), note: "" }] });
    await answerQuotation(me, customer(), { revisionId: change, action: "reject", text: "No", close: false });
    expect(await getCase(owner, booking)).toMatchObject({ status: "AWAITING_ADVANCE", agreedPaise: rs(20000) });
    await expect(askForChange(me, { ...asCustomer, customerId: new Types.ObjectId() }, wish)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
