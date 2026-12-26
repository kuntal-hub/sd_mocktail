import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { newRequestKey } from "@/core/money-form";
import type { BusinessContext } from "@/lib/db/scoped";
import { withTransaction } from "@/lib/db/transaction";
import { Booking, StatusHistory } from "@/modules/bookings/model";
import { findCaseChoices, getCase, getMyBooking, listCases, listMyBookings } from "@/modules/bookings/queries";
import { caseDetails } from "@/modules/bookings/schema";
import { correctStatus, loadCase, moveCase, openEnquiry, type OwnerContext } from "@/modules/bookings/service";
import { saveDetails } from "@/modules/bookings/stages";
import { Customer } from "@/modules/customers/model";
import { Enquiry } from "@/modules/enquiries/model";
import { ownerEnquiryForm, quickQuoteForm } from "@/modules/enquiries/schema";
import { recordEnquiry, submitQuickQuote } from "@/modules/enquiries/service";
import { Notification } from "@/modules/notifications/model";
import { AuditLog } from "@/modules/system/model";
import { User } from "@/modules/users/model";
import { createOwner } from "@/modules/users/service";
import { runSeedSteps } from "../../scripts/lib/seed-steps";
import { clearAccounts, setupBusiness } from "../setup/auth";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let ctx: BusinessContext;
let owner: OwnerContext;

beforeAll(async () => {
  ctx = await setupBusiness();
  await Promise.all([Booking, StatusHistory, Enquiry].map((m) => m.init()));
  await runSeedSteps(ctx);
});
beforeEach(async () => {
  await clearAccounts();
  for (const m of [Enquiry, Booking, StatusHistory]) await m.collection.deleteMany({});
  await createOwner(ctx, { name: "Owner", email: "owner@example.com", password: "owner password 1" });
  owner = { ...ctx, userId: (await User.findOne({ role: "owner" }).lean())!._id };
});

const quote = (over: object = {}) =>
  submitQuickQuote(
    ctx,
    quickQuoteForm.parse({
      eventType: "wedding",
      date: "2099-02-14",
      place: "Salt Lake",
      guests: "350",
      services: ["catering", "decoration"],
      service: "",
      theme: "",
      vendors: [], dishes: [],
      message: "",
      name: "Mita Roy",
      phone: "98300 11111",
      email: "",
      locale: "bn",
      website: "",
      elapsedMs: 9000,
      key: randomUUID(),
      ...over,
    }),
    null,
  );
const record = async (over: object = {}) => {
  const { eventTypes, categories } = await findCaseChoices(ctx);
  return recordEnquiry(
    owner,
    ownerEnquiryForm.parse({
      customerId: "",
      name: "Rahul Sen",
      phone: "9830022222",
      email: "",
      locale: "en",
      eventTypeId: eventTypes[0]!.id,
      date: "",
      place: "Howrah",
      guests: "80",
      categoryIds: [categories[0]!.id],
      message: "Called in the morning",
      key: newRequestKey(),
      ...over,
    }),
  );
};

describe("opening an enquiry (WF-T02)", () => {
  it("moves it to Under Review once, also when it is opened twice at the same moment", async () => {
    await quote();
    const enquiry = (await Enquiry.findOne().lean())!;
    const id = enquiry._id.toHexString();
    expect(await Booking.findOne().lean()).toMatchObject({ status: "ENQUIRY_SUBMITTED", ownerUnread: true });
    await Promise.all([openEnquiry(owner, id), openEnquiry(owner, id)]);
    await openEnquiry(owner, id);
    expect(await Booking.findOne().lean()).toMatchObject({ status: "UNDER_REVIEW", ownerUnread: false });
    const history = await StatusHistory.find().sort({ at: 1, _id: 1 }).lean();
    expect(history.map((h) => [h.from, h.to, h.actorRole])).toEqual([
      ["DRAFT", "ENQUIRY_SUBMITTED", "customer"],
      ["ENQUIRY_SUBMITTED", "UNDER_REVIEW", "owner"],
    ]);
  });
});

describe("a request the owner writes down (D-210)", () => {
  it("opens a case under review, without telling the owner about it", async () => {
    const id = await record();
    const booking = await getCase(owner, id);
    expect(booking).toMatchObject({ status: "UNDER_REVIEW", place: "Howrah", guestCount: 80, customer: { name: "Rahul Sen" } });
    expect(booking!.number).toMatch(/^SD-BK-/);
    expect(booking!.history).toHaveLength(2);
    expect(await Enquiry.findOne().lean()).toMatchObject({ source: "owner", request: { message: "Called in the morning" } });
    expect(await Notification.countDocuments()).toBe(0);
  });

  it("makes one case for a double tap and can use a known customer", async () => {
    const key = newRequestKey();
    expect(await record({ key })).toBe(await record({ key }));
    const customer = (await Customer.findOne().lean())!;
    await record({ customerId: customer._id.toHexString(), name: "", phone: "" });
    expect(await Booking.countDocuments({ customerId: customer._id })).toBe(2);
    await expect(record({ customerId: new Types.ObjectId().toHexString() })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("moving a booking", () => {
  it("writes nothing when the move is not allowed or fails half way", async () => {
    const id = await record();
    const booking = await loadCase(owner, id);
    const by = { actor: { role: "owner" as const, userId: owner.userId } };
    await expect(withTransaction(() => moveCase(owner, booking, "CONFIRMED", { ...by, facts: { advance: { requiredPaise: 1, verifiedPaise: 1 } } }))).rejects.toMatchObject({
      code: "ILLEGAL_TRANSITION",
    });
    await expect(
      withTransaction(async () => {
        await moveCase(owner, booking, "QUOTATION_PREPARED", by);
        throw new Error("later step failed");
      }),
    ).rejects.toThrow("later step failed");
    expect((await loadCase(owner, id)).status).toBe("UNDER_REVIEW");
    expect(await StatusHistory.countDocuments()).toBe(2);
  });

  it("gives a conflict to the second of two people", async () => {
    const seen = await loadCase(owner, await record());
    const move = () => withTransaction(() => moveCase(owner, seen, "QUOTATION_PREPARED", { actor: { role: "owner", userId: owner.userId } }));
    await move();
    await expect(move()).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("lets the owner correct a status with a reason, which goes to the log, but never past an unaccepted price", async () => {
    const id = await record();
    const { version } = await loadCase(owner, id);
    await expect(correctStatus(owner, { id, version, to: "CONFIRMED", reason: "It is" })).rejects.toMatchObject({ code: "ILLEGAL_TRANSITION" });
    await correctStatus(owner, { id, version, to: "NEGOTIATION", reason: "Pressed the wrong button" });
    expect((await getCase(owner, id))!.history.at(-1)).toMatchObject({ to: "NEGOTIATION", isCorrection: true, note: "Pressed the wrong button" });
    expect(await AuditLog.countDocuments({ action: "booking.statusCorrected" })).toBe(1);
  });
});

describe("event details", () => {
  it("saves them, works out an end after midnight, and refuses an old version", async () => {
    const id = await record();
    const before = (await getCase(owner, id))!;
    const input = caseDetails.parse({
      id,
      version: before.version,
      eventTypeId: before.eventTypeId,
      eventDate: "2099-03-01",
      startTime: "19:00",
      endTime: "01:00",
      place: "New Town",
      guestCount: "120",
      zoneId: "",
      services: before.services.map((s) => ({ categoryId: s.categoryId, serviceId: "", fulfilment: "vendor" })),
    });
    await saveDetails(owner, input);
    const row = (await Booking.findById(id).lean())!;
    expect(row).toMatchObject({ eventDate: "2099-03-01", guestCount: 120, services: [{ fulfilment: "vendor" }] });
    expect(row.endsAt!.getTime() - row.startsAt!.getTime()).toBe(6 * 60 * 60 * 1000);
    await expect(saveDetails(owner, input)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("lists and ownership", () => {
  it("finds a booking by its last digits and by the customer's name", async () => {
    const id = await record();
    const number = (await getCase(owner, id))!.number;
    const find = async (q: string) => (await listCases(owner, { q, view: "all", page: 1 })).items.map((i) => i.id);
    expect(await find(number.slice(-4))).toEqual([id]);
    expect(await find("sen")).toEqual([id]);
    expect(await find("nobody")).toEqual([]);
  });

  it("shows a customer only their own bookings, with the simple timeline and none of the owner's words", async () => {
    const id = await record();
    const customerId = (await Customer.findOne().lean())!._id;
    const mine = await getMyBooking({ ...ctx, customerId }, id);
    expect(mine!.timeline.filter((t) => t.state !== "upcoming").map((t) => t.step)).toEqual(["received", "preparing_quotation"]);
    expect(JSON.stringify(mine)).not.toMatch(/fulfilment|ownerNotes|UNDER_REVIEW/);
    const stranger = { ...ctx, customerId: new Types.ObjectId() };
    expect(await getMyBooking(stranger, id)).toBeNull();
    expect(await listMyBookings(stranger)).toEqual([]);
    expect(await getCase({ businessId: new Types.ObjectId() }, id)).toBeNull();
  });
});
