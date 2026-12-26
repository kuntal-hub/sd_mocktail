import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, toLocalDate } from "@/core/dates";
import { Booking, CalendarBlock } from "@/modules/bookings/model";
import { listEventTypes, listPublicCategories } from "@/modules/catalog/queries";
import { saveServicePrice } from "@/modules/catalog/service";
import { servicePriceInput } from "@/modules/catalog/schema";
import { Enquiry } from "@/modules/enquiries/model";
import { getRequestedPlan } from "@/modules/enquiries/queries";
import { EventPlan } from "@/modules/events/model";
import { findMyRequest, findSentPlan, getEventDraft, getServiceDraft, listPlanDrafts } from "@/modules/events/queries";
import { sendPlan } from "@/modules/events/send";
import { deletePlanDraft, saveCateringDraft, saveEventPlan, savePackageDraft, saveServicePlan } from "@/modules/events/service";
import { type DraftSaved, emptyDraft, NO_BUDGET, type PlanDraft } from "@/modules/menus/draft";
import type { Customer } from "@/modules/menus/service";
import { draftFromBase } from "@/modules/packages/base";
import { Package } from "@/modules/packages/model";
import { getPackageToCustomise } from "@/modules/packages/queries";
import { getQuotation } from "@/modules/quotations/queries";
import { startDraft } from "@/modules/quotations/service";
import { deleteCustomerAccount } from "@/modules/users/service";
import { clearBookings, EVENT_DAY, newCustomer, type TestCustomer } from "../setup/bookings";
import { draftMenu, formSections, offerPackage, plainDishes, saveInput, setTestRates } from "../setup/packages";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

/** BME-01, BME-03 to BME-07, IMP-15: an event from the first draft to one enquiry, and never two. */
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let owner: TestOwner;
let me: TestCustomer;
let dishes: string[];
let mandap: string;
let occasion: string;
let food: string;
let look: string;
let photo: string;

beforeAll(async () => {
  owner = await setupCatalogue();
  await setTestRates(owner);
  dishes = await plainDishes(owner, 6);
  mandap = await serviceId("mandap");
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "25000" }) })));
  occasion = (await listEventTypes(owner))[0]!.id;
  const categories = await listPublicCategories(owner);
  const of = (key: string) => categories.find((c) => c.illustrationKey === key)!.id;
  [food, look, photo] = [of("catering"), of("decoration"), of("photography-videography")];
});
beforeEach(async () => {
  await clearBookings();
  me = await newCustomer(owner);
});

const event = (over: Partial<PlanDraft> = {}): PlanDraft =>
  emptyDraft({
    name: "Riya's wedding",
    eventTypeId: occasion,
    guests: 120,
    eventDate: EVENT_DAY,
    startTime: "18:00",
    endTime: "01:00",
    venue: "Rose Garden",
    place: "Salt Lake",
    catering: "open",
    categoryIds: [food, look, photo],
    sections: draftMenu(dishes),
    services: [{ serviceId: mandap, ruleId: "", qty: null }],
    optionalIds: [mandap],
    budget: { mode: "exact", minPaise: null, maxPaise: 30_000_000, strict: true },
    notes: "Two guests use a wheelchair",
    step: 10,
    ...over,
  });
const shownBy = (saved: DraftSaved) => saved.price && { status: saved.price.status, totalPaise: saved.price.totalPaise };
const send = (who: Customer, saved: DraftSaved, over: object = {}) =>
  sendPlan(who, { id: saved.id, version: saved.version, shown: shownBy(saved), locale: "en", ...over });

describe("the draft of an event", () => {
  it("comes back exactly as it was saved, with its step, budget and times", async () => {
    const draft = event({ allocations: [{ categoryId: food, paise: 20_000_000 }], setting: "outdoor", diet: "both" });
    const { id } = await saveEventPlan(me, saveInput(draft));
    expect((await getEventDraft(me, id))!.draft).toEqual(draft);
  });

  it("has no price while nothing is chosen, and never one of zero", async () => {
    const saved = await saveEventPlan(me, saveInput(event({ sections: [], services: [], optionalIds: [] })));
    expect(saved.price).toBeNull();
  });

  it("belongs to one customer: another one can neither read, save nor send it", async () => {
    const other = await newCustomer(owner);
    const saved = await saveEventPlan(me, saveInput(event()));
    expect(await getEventDraft(other, saved.id)).toBeNull();
    await expect(saveEventPlan(other, saveInput(event(), { id: saved.id }))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(send(other, saved)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("refuses names from outside this catalogue", async () => {
    await expect(saveEventPlan(me, saveInput(event({ categoryIds: ["f".repeat(24)] })))).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(saveEventPlan(me, saveInput(event({ optionalIds: [photo] })))).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("sending it", () => {
  it("makes one enquiry and one booking with everything that was planned", async () => {
    const saved = await saveEventPlan(me, saveInput(event()));
    const { number, bookingId } = await send(me, saved);
    const enquiry = (await Enquiry.findOne({ enquiryNumber: number }).lean())!;
    expect(enquiry).toMatchObject({
      source: "wizard",
      request: { eventDate: EVENT_DAY, place: "Rose Garden, Salt Lake", guestCount: 120, message: "Two guests use a wheelchair" },
    });
    const plan = (await getRequestedPlan(owner, enquiry._id))!;
    expect(plan).toMatchObject({
      startTime: "18:00",
      endTime: "01:00",
      budget: { mode: "exact", maxPaise: 30_000_000, strict: true },
      price: { status: saved.price!.status, totalPaise: saved.price!.totalPaise },
      choices: { cateringType: "COMPLETE", services: [{ serviceId: mandap, ruleId: "", qty: null }] },
    });
    expect(plan.catering!.menu[0]!.places).toHaveLength(dishes.length);
    expect(plan.undecided.map((x) => x.en)).toHaveLength(1); // photography was wanted, and nothing chosen for it
    expect(JSON.stringify(plan)).not.toMatch(/cost|margin|profit|commission/i);

    const booking = (await Booking.findById(bookingId).lean())!;
    expect(booking).toMatchObject({ status: "ENQUIRY_SUBMITTED", startTime: "18:00", endTime: "01:00", guestCount: 120 });
    expect(booking.services.map((s) => s.categoryId!.toHexString()).sort()).toEqual([food, look, photo].sort());
    expect(await findMyRequest(me, number)).toEqual({ number, bookingId });
    expect(await findMyRequest(await newCustomer(owner), number)).toBeNull();
  });

  it("answers a double tap, two tabs and a repeated request with the first number", async () => {
    const saved = await saveEventPlan(me, saveInput(event()));
    const answers = await Promise.allSettled([send(me, saved), send(me, saved), send(me, saved)]);
    const numbers = answers.flatMap((a) => (a.status === "fulfilled" ? [a.value.number] : []));
    numbers.push((await send(me, saved)).number);
    expect(new Set(numbers).size).toBe(1);
    expect(await Enquiry.countDocuments({ customerId: me.customerId })).toBe(1);
    expect(await Booking.countDocuments({ customerId: me.customerId })).toBe(1);
  });

  it("closes the plan: a late save changes nothing, and it is no draft any more", async () => {
    const input = saveInput(event());
    const saved = await saveEventPlan(me, input);
    await send(me, saved);
    const late = { messageKey: "builder.errors.sent", code: "NOT_FOUND" };
    await expect(saveEventPlan(me, { ...input, id: saved.id, clientRev: 2, draft: event({ guests: 5 }) })).rejects.toMatchObject(late);
    await expect(saveEventPlan(me, { ...input, draft: event({ guests: 5 }) })).rejects.toMatchObject(late); // the first save, repeated
    await expect(deletePlanDraft(me, saved.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await EventPlan.findById(saved.id).lean())!.details.guestCount).toBe(120);
    expect(await getEventDraft(me, saved.id)).toBeNull();
    expect(await listPlanDrafts(me)).toEqual([]);
    expect(await findSentPlan(me, saved.id)).not.toBeNull();
  });

  it("sends only the version and the price that were on the screen", async () => {
    const saved = await saveEventPlan(me, saveInput(event()));
    await expect(send(me, saved, { version: saved.version + 1 })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(send(me, saved, { shown: { status: "PRICED", totalPaise: 100 } })).rejects.toMatchObject({ code: "PRICE_CHANGED" });
    expect(await Enquiry.countDocuments()).toBe(0);
  });

  it("needs an occasion, a place and a number of guests, and whole times", async () => {
    for (const part of [{ eventTypeId: "" }, { venue: "", place: "" }, { guests: 0 }, { endTime: "" }] satisfies Partial<PlanDraft>[]) {
      const saved = await saveEventPlan(me, saveInput(event(part)));
      await expect(send(me, saved), JSON.stringify(part)).rejects.toMatchObject({ code: "VALIDATION" });
    }
  });

  it("goes without a date, a menu or a budget, and then says Price on Request, not zero", async () => {
    const open = event({ eventDate: "", sections: [], services: [], optionalIds: [], budget: NO_BUDGET });
    const { number } = await send(me, await saveEventPlan(me, saveInput(open)));
    const row = (await Enquiry.findOne({ enquiryNumber: number }).lean())!;
    const plan = (await getRequestedPlan(owner, row._id))!;
    expect(plan.price).toMatchObject({ status: "ON_REQUEST", totalPaise: null });
    expect(plan.undecided).toHaveLength(3);
    expect(plan.catering).toBeNull();
  });

  it("takes a closed day, and refuses one that is too near", async () => {
    await CalendarBlock.create({ businessId: owner.businessId, date: EVENT_DAY, reason: "Family" });
    await send(me, await saveEventPlan(me, saveInput(event())));
    const soon = await saveEventPlan(me, saveInput(event({ eventDate: addDays(toLocalDate(), 1) })));
    await expect(send(me, soon)).rejects.toMatchObject({ code: "VALIDATION", messageKey: "event.send.errors.tooSoon" });
  });

  it("gives the owner a first quotation with the same menu, services and price", async () => {
    const saved = await saveEventPlan(me, saveInput(event()));
    const { bookingId } = await send(me, saved);
    const quotation = (await getQuotation(owner, await startDraft(owner, { bookingId, changeRequestId: "" })))!;
    expect(quotation.input).toMatchObject({ guests: 120, cateringType: "COMPLETE", services: [{ serviceId: mandap }] });
    expect(quotation.input.menu.flatMap((m) => m.dishIds)).toEqual(dishes);
    expect(quotation.preview!.totals!.totalPaise).toBe(saved.price!.totalPaise);
  });
});

describe("the other builders send in the same way", () => {
  it("catering alone", async () => {
    const saved = await saveCateringDraft(me, saveInput(event({ services: [], optionalIds: [] })));
    const { number } = await send(me, saved);
    const row = (await Enquiry.findOne({ enquiryNumber: number }).lean())!;
    expect(row).toMatchObject({ source: "catering", request: { plan: { budget: null } } });
    expect((await Booking.findOne({ customerId: me.customerId }).lean())!.services).toHaveLength(1);
  });

  it("a customer's own version of a package, which stays as it is", async () => {
    const packageId = await offerPackage(owner, { guests: "300", basePrice: "135000", sections: formSections(dishes.slice(0, 3)) });
    const before = await Package.findById(packageId).lean();
    const base = (await getPackageToCustomise(owner, before!.slug))!.copy.base;
    const { eventTypeId, eventDate, place } = event();
    const saved = await savePackageDraft(me, packageId, saveInput({ ...draftFromBase(base, "Ours"), eventTypeId, eventDate, place }));
    const { number } = await send(me, saved);
    const row = (await Enquiry.findOne({ enquiryNumber: number }).lean())!;
    expect(row).toMatchObject({ source: "package", request: { plan: { package: { packageId }, price: { totalPaise: 13_500_000 } } } });
    expect(await Package.findById(packageId).lean()).toEqual(before);
  });

  it("a changed package becomes a quotation from that package, with the changes and at the same price", async () => {
    const packageId = await offerPackage(owner, { guests: "300", basePrice: "135000", sections: formSections(dishes.slice(0, 3)) });
    const { copy } = (await getPackageToCustomise(owner, (await Package.findById(packageId).lean())!.slug))!;
    const { eventTypeId, eventDate, place } = event();
    const changed = { ...draftFromBase(copy.base, "Ours"), guests: 350, services: [{ serviceId: mandap, ruleId: "" as const, qty: null }], eventTypeId, eventDate, place };
    const saved = await savePackageDraft(me, packageId, saveInput(changed));
    expect(saved.price!.totalPaise).toBeGreaterThan(13_500_000 + 2_500_000);
    const { bookingId } = await send(me, saved);
    const quotation = (await getQuotation(owner, await startDraft(owner, { bookingId, changeRequestId: "" })))!;
    expect(quotation.input).toMatchObject({ packageId, guests: 350, services: [{ serviceId: mandap }] });
    expect(quotation.preview!.totals!.totalPaise).toBe(saved.price!.totalPaise);
  });

  it("one service, and nothing of another kind beside it", async () => {
    const one = event({ categoryIds: [look], sections: [], optionalIds: [] });
    const saved = await saveServicePlan(me, saveInput(one));
    expect((await getServiceDraft(me, saved.id))!.draft).toMatchObject({ catering: "none", budget: NO_BUDGET });
    const { number } = await send(me, saved);
    expect((await Enquiry.findOne({ enquiryNumber: number }).lean())!).toMatchObject({ source: "single_service", request: { plan: { price: { totalPaise: 2_500_000 } } } });
    await expect(saveServicePlan(me, saveInput({ ...one, categoryIds: [photo] }))).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

it("a customer who is deleted leaves no words of theirs in a sent plan (SEC-12)", async () => {
  await send(me, await saveEventPlan(me, saveInput(event())));
  await deleteCustomerAccount(owner, me.customerId);
  const row = (await EventPlan.findOne({ customerId: me.customerId }).lean())!;
  expect(row).toMatchObject({ title: "", status: "submitted", details: { specialRequirements: "", venue: "", place: "" } });
});
