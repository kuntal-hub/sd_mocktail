import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getMyOverview } from "@/modules/bookings/overview";
import { listEventTypes, listPublicCategories } from "@/modules/catalog/queries";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { getMyRequest } from "@/modules/enquiries/my-request";
import { getSharedEvent, listPlanDrafts } from "@/modules/events/queries";
import { sendPlan } from "@/modules/events/send";
import { deletePlanDraft, forgetPlanDrafts, saveEventPlan, shareOwnPlan } from "@/modules/events/service";
import { emptyDraft, type PlanDraft } from "@/modules/menus/draft";
import { findShare } from "@/modules/shares/queries";
import { accept, clearBookings, EVENT_DAY, newCustomer, pay, quickQuote, sendQuotation, type TestCustomer } from "../setup/bookings";
import { draftMenu, plainDishes, saveInput, setTestRates } from "../setup/packages";
import { rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

/** CUS-04 to CUS-06: the start page's numbers, the budget in the list of plans, and the request inside a booking. */
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let owner: TestOwner;
let me: TestCustomer;
let mandap: string;
let dishes: string[];
let occasion: string;
let look: string;
let food: string;

beforeAll(async () => {
  owner = await setupCatalogue();
  await setTestRates(owner);
  dishes = await plainDishes(owner, 4);
  mandap = await serviceId("mandap");
  await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "25000" }) })));
  occasion = (await listEventTypes(owner))[0]!.id;
  const categories = await listPublicCategories(owner);
  look = categories.find((c) => c.illustrationKey === "decoration")!.id;
  food = categories.find((c) => c.illustrationKey === "catering")!.id;
});
beforeEach(async () => {
  await clearBookings();
  me = await newCustomer(owner);
});

const event = (over: Partial<PlanDraft> = {}) =>
  emptyDraft({
    eventTypeId: occasion, guests: 100, eventDate: EVENT_DAY, place: "Salt Lake", catering: "open", categoryIds: [food, look], sections: draftMenu(dishes),
    services: [{ serviceId: mandap, ruleId: "", qty: null }], budget: { mode: "per_person", minPaise: null, maxPaise: 100_000, strict: false }, ...over,
  });

describe("the customer's start page", () => {
  it("has nothing to add up for someone new", async () => {
    expect(await getMyOverview(me)).toEqual({ all: [], upcoming: [], waiting: 0, confirmed: 0, money: null });
  });

  it("follows a booking from the request to the advance, in the engine's figures", async () => {
    const bookingId = await quickQuote(me);
    expect(await getMyOverview(me)).toMatchObject({ waiting: 0, confirmed: 0, upcoming: [], money: null });

    const quotation = await sendQuotation(owner, bookingId, mandap);
    expect(await getMyOverview(me)).toMatchObject({ waiting: 1, money: null });

    await accept(me, quotation);
    const agreed = (await getMyOverview(me)).money!;
    expect(agreed.agreedPaise).toBeGreaterThan(0);
    expect(agreed).toMatchObject({ paidPaise: 0, duePaise: agreed.agreedPaise });

    await pay(owner, bookingId, String(agreed.agreedPaise / 100));
    const after = await getMyOverview(me);
    expect(after.money).toEqual({ agreedPaise: agreed.agreedPaise, paidPaise: agreed.agreedPaise, duePaise: 0 });
    expect(after).toMatchObject({ waiting: 0, confirmed: 1 });
    expect(after.upcoming.map((b) => b.id)).toEqual([bookingId]);
    // The day after the event it is no longer "coming up".
    expect((await getMyOverview(me, "2099-01-01" as never)).upcoming).toEqual([]);
  });

  it("belongs to one customer and holds nothing private", async () => {
    const bookingId = await quickQuote(me);
    await accept(me, await sendQuotation(owner, bookingId, mandap));
    expect(await getMyOverview(await newCustomer(owner))).toMatchObject({ all: [], money: null });
    expect(JSON.stringify(await getMyOverview(me))).not.toMatch(/cost|margin|profit|commission|vendor/i);
  });
});

describe("plans and requests", () => {
  it("lists the budget of a plan for the whole event", async () => {
    await saveEventPlan(me, saveInput(event()));
    await saveEventPlan(me, saveInput(event({ budget: { mode: "", minPaise: null, maxPaise: null, strict: false } })));
    expect((await listPlanDrafts(me)).map((p) => p.budgetPaise).sort()).toEqual([10_000_000, null]);
  });

  it("shows the customer the menu and services they asked for, without prices, and nobody else", async () => {
    const saved = await saveEventPlan(me, saveInput(event()));
    const { bookingId } = await sendPlan(me, { id: saved.id, version: saved.version, shown: null, locale: "en" });
    const request = (await getMyRequest(me, bookingId))!;
    expect(request.catering!.menu.flatMap((s) => s.places)).toHaveLength(dishes.length);
    expect(request.number).toMatch(/^SD-ENQ-/);
    expect(request.services).toHaveLength(1);
    expect(JSON.stringify(request)).not.toMatch(/paise|budget|Id"/i);
    expect(await getMyRequest(await newCustomer(owner), bookingId)).toBeNull();
    expect(await getMyRequest(me, await quickQuote(me))).toBeNull(); // a quick quote has no plan
    expect(await getMyRequest(me, "nonsense")).toBeNull();
  });

  it("is shared through a private link without money or private words, until it is deleted", async () => {
    const saved = await saveEventPlan(me, saveInput(event({ name: "Riya", notes: "please keep this quiet" })));
    await expect(shareOwnPlan(await newCustomer(owner), saved.id, 7)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const token = await shareOwnPlan(me, saved.id, 7);
    const share = (await findShare(owner, token))!;
    expect(share.kind).toBe("event");
    const view = (await getSharedEvent(owner, share.resourceId))!;
    expect(view).toMatchObject({ name: "Riya", place: "Salt Lake", guests: 100, eventDate: EVENT_DAY });
    expect(view.services).toHaveLength(1);
    expect(view.menu.flatMap((s) => s.places)).toHaveLength(dishes.length);
    expect(JSON.stringify(view)).not.toMatch(/paise|budget|quiet/i);
    await deletePlanDraft(me, saved.id);
    expect(await findShare(owner, token)).toBeNull();
    expect(await getSharedEvent(owner, share.resourceId)).toBeNull();
  });

  it("stops the links of a customer whose details are removed", async () => {
    const saved = await saveEventPlan(me, saveInput(event()));
    const token = await shareOwnPlan(me, saved.id, 30);
    await sendPlan(me, { id: saved.id, version: saved.version, shown: null, locale: "en" });
    expect(await findShare(owner, token)).not.toBeNull();
    await forgetPlanDrafts(owner, me.customerId);
    expect(await findShare(owner, token)).toBeNull();
  });
});