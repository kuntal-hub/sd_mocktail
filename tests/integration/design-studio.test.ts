import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AssistantQuestion } from "@/lib/ai";
import { emptyDraft } from "@/modules/menus/draft";
import { planChoices } from "@/modules/menus/builder-setup";
import { Settings } from "@/modules/business/model";
import { listEventTypes, listPublicServices } from "@/modules/catalog/queries";
import * as conceptActions from "@/modules/concepts/actions";
import { DesignConcept } from "@/modules/concepts/model";
import { canAssist, getConcept, listConcepts } from "@/modules/concepts/queries";
import { conceptForm, type ConceptValues } from "@/modules/concepts/schema";
import { saveConcept } from "@/modules/concepts/service";
import { startingEvent } from "@/modules/events/start";
import { RateLimit } from "@/modules/system/model";
import { TastingRequest } from "@/modules/tastings/model";
import { DECOR_AREAS } from "@/modules/themes/constants";
import { listPublicThemes } from "@/modules/themes/queries";
import { ensureThemes } from "@/modules/themes/service";
import { createOwner, deleteCustomerAccount } from "@/modules/users/service";
import { clearAccounts, headersFor } from "../setup/auth";
import { clearBookings, newCustomer, newVendor, type TestCustomer } from "../setup/bookings";
import { forbiddenIn } from "../setup/forbidden";
import { setupCatalogue, type TestOwner } from "../setup/pricing";

/** §14.1: looks from the planner and from an outside service, their limits, and their way into a plan. */
const state = vi.hoisted(() => ({
  headers: new Headers(),
  on: false,
  asked: [] as unknown[],
  answer: (() => "") as () => string,
}));
vi.mock("next/headers", () => ({
  headers: async () => state.headers,
  cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }),
}));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), refresh: () => {} }));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), connection: async () => {} }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (ns: string | { namespace: string }) => (key: string, values?: Record<string, string>) => `${typeof ns === "string" ? ns : ns.namespace}.${key}${values ? ` ${Object.values(values).join(" ")}` : ""}`,
}));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);
vi.mock("@/lib/ai", () => ({
  hasAssistant: () => state.on,
  askAssistant: async (question: unknown) => {
    state.asked.push(question);
    return state.answer();
  },
}));

const OWNER = { name: "Owner", email: "owner@example.com", password: "owner password 1" };
let owner: TestOwner;
let me: TestCustomer;

beforeAll(async () => {
  owner = await setupCatalogue();
  await ensureThemes(owner);
  await DesignConcept.init();
  await TastingRequest.init();
});
beforeEach(async () => {
  await clearAccounts();
  await clearBookings();
  await DesignConcept.collection.deleteMany({});
  await RateLimit.collection.deleteMany({});
  owner = { ...owner, userId: await createOwner(owner, OWNER) };
  me = await newCustomer(owner);
  state.headers = await headersFor(me.email);
  state.on = false;
  state.asked = [];
  state.answer = () => JSON.stringify(idea);
  await limits(5, 100);
});

const limits = (perCustomerPerDay: number, globalPerDay: number) => Settings.collection.updateOne({ businessId: owner.businessId }, { $set: { ai: { perCustomerPerDay, globalPerDay } } });
const idea = {
  name: "Evening of lamps",
  story: "Warm light and deep green.",
  palette: [{ name: "Green", hex: "#123D32" }],
  areas: DECOR_AREAS.map((area) => ({ area, text: `Something for the ${area}.` })),
  menuMood: "Slow and generous.",
  services: ["mandap", "elephant-ride"],
};
const wish = (over: object = {}) => ({ eventTypeId: "", themeId: "", setting: "", budget: null, colours: "", wishes: "", photo: "", ...over });
const look = (over: Partial<ConceptValues> = {}): ConceptValues => ({
  id: "", version: 0, source: "planner", eventTypeId: "", themeId: "", setting: "indoor", name: "Our evening", story: "Calm.",
  palette: [{ name: "Wine", hex: "#5a1027" }], areas: [{ area: "stage", text: "Velvet" }, { area: "tables", text: " " }], menuMood: "", serviceIds: [], ...over,
});
const save = (over: Partial<ConceptValues> = {}, self = me) => saveConcept(self, conceptForm.parse(look(over)));

describe("a look", () => {
  it("is kept, changed and taken away by its own customer only", async () => {
    const id = await save();
    expect(await getConcept(me, id)).toMatchObject({ name: "Our evening", palette: [{ name: "Wine", hex: "#5A1027" }], source: "planner" });
    expect((await getConcept(me, id))!.areas.filter((a) => a.text)).toEqual([{ area: "stage", text: "Velvet" }]);
    await save({ id, version: 0, name: "Another evening" });
    await expect(save({ id, version: 0 })).rejects.toMatchObject({ code: "CONFLICT" });
    const other = await newCustomer(owner);
    expect(await getConcept(other, id)).toBeNull();
    expect(await listConcepts(other)).toEqual([]);
    await expect(save({ id, version: 1 }, other)).rejects.toMatchObject({ code: "NOT_FOUND" });
    state.headers = await headersFor(other.email);
    expect(await conceptActions.removeConceptAction(id)).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    state.headers = await headersFor(me.email);
    expect(await conceptActions.removeConceptAction(id)).toMatchObject({ ok: true });
    expect(await listConcepts(me)).toEqual([]);
    expect(await DesignConcept.countDocuments({})).toBe(1); // archived, not deleted
  });

  it("takes only themes, occasions and services that are on the website", async () => {
    const unknown = "a".repeat(24);
    await expect(save({ themeId: unknown })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(save({ eventTypeId: unknown })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(save({ serviceIds: [unknown] })).rejects.toMatchObject({ fieldErrors: { serviceIds: "studio.errors.serviceGone" } });
  });

  it("starts a plan with its theme, services and words", async () => {
    const [themes, eventTypes, services] = await Promise.all([listPublicThemes(owner), listEventTypes(owner), listPublicServices(owner)]);
    const mandap = services.find((s) => s.slug === "mandap")!;
    const id = await save({ themeId: themes[1]!.id, eventTypeId: eventTypes[0]!.id, serviceIds: [mandap.id], menuMood: "Slow" });
    const choices = await planChoices(owner, null);
    const draft = (await startingEvent(owner, emptyDraft({ catering: "none" }), choices, { concept: id }, me))!;
    expect(draft).toMatchObject({ themeId: themes[1]!.id, eventTypeId: eventTypes[0]!.id, setting: "indoor", services: [{ serviceId: mandap.id, ruleId: "", qty: null }] });
    expect(draft.categoryIds).toContain(mandap.category.id);
    for (const part of ["Our evening", "Wine", "Velvet", "Slow"]) expect(draft.notes).toContain(part);
    // Someone else's look, or none at all, starts nothing.
    expect(await startingEvent(owner, emptyDraft(), choices, { concept: id }, await newCustomer(owner))).toBeNull();
    expect(await startingEvent(owner, emptyDraft(), choices, { concept: id })).toBeNull();
  });

  it("goes when the customer's personal details are removed", async () => {
    await save();
    await TastingRequest.create([{ businessId: owner.businessId, createdBy: me.userId, customerId: me.customerId, date: "2027-01-10", time: "11:00", participants: 2, deducted: false, note: "Call Ananya" }]);
    await deleteCustomerAccount(owner, me.customerId);
    expect(await DesignConcept.countDocuments({})).toBe(0);
    expect(await TastingRequest.findOne({}).lean()).toMatchObject({ note: null, status: "cancelled" });
  });
});

describe("an idea from outside", () => {
  it("does not exist without a key or with a limit of 0", async () => {
    expect(await canAssist(owner)).toBe(false);
    expect(await conceptActions.askForIdeaAction(wish())).toMatchObject({ ok: true, data: { kind: "planner" } });
    state.on = true;
    expect(await canAssist(owner)).toBe(true);
    await limits(0, 100);
    expect(await canAssist(owner)).toBe(false);
    expect(await conceptActions.askForIdeaAction(wish())).toMatchObject({ ok: true, data: { kind: "planner", reason: "limit" } });
    expect(state.asked).toEqual([]);
  });

  it("names only services we have, and nothing is saved by itself", async () => {
    state.on = true;
    const mandap = (await listPublicServices(owner)).find((s) => s.slug === "mandap")!;
    const result = await conceptActions.askForIdeaAction(wish());
    expect(result).toMatchObject({ ok: true, data: { kind: "idea", look: { name: "Evening of lamps", serviceIds: [mandap.id] } } });
    expect(forbiddenIn(result)).toEqual([]);
    expect(await DesignConcept.countDocuments({})).toBe(0);
  });

  it("is asked for without anything that says who the customer is", async () => {
    state.on = true;
    await conceptActions.askForIdeaAction(wish({ wishes: "I am Test, call 98300 12345 or mail me@example.com. Marigold please", colours: "red", budget: 50_000_000 }));
    const sent = JSON.stringify(state.asked[0]);
    expect(sent).toContain("Marigold please");
    for (const secret of ["98300", "12345", "me@example.com", me.email, me.customerId.toHexString(), me.userId.toHexString()]) expect(sent).not.toContain(secret);
    expect((state.asked[0] as AssistantQuestion).photo).toBeNull();
  });

  it("gives way to the planner when the answer is no good or does not come", async () => {
    state.on = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const answer of [() => JSON.stringify({ ...idea, price: 5 }), () => "sorry", () => { throw new Error("quota for Marigold"); }]) {
      state.answer = answer;
      expect(await conceptActions.askForIdeaAction(wish({ wishes: "Marigold" }))).toMatchObject({ ok: true, data: { kind: "planner", reason: "failed" } });
    }
    expect(log.mock.calls.flat().join(" ")).not.toContain("Marigold");
    log.mockRestore();
  });

  it("stops at the limit of the customer, and at the limit of the day for everybody", async () => {
    state.on = true;
    await limits(2, 3);
    const ask = async () => ((await conceptActions.askForIdeaAction(wish())) as { data: { kind: string } }).data.kind;
    expect([await ask(), await ask(), await ask()]).toEqual(["idea", "idea", "planner"]);
    const other = await newCustomer(owner);
    state.headers = await headersFor(other.email);
    expect([await ask(), await ask()]).toEqual(["idea", "planner"]);
    expect(state.asked).toHaveLength(3);
  });

  it("takes a photo only as a small JPEG", async () => {
    state.on = true;
    expect(await conceptActions.askForIdeaAction(wish({ photo: "PHN2Zz4=" }))).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await conceptActions.askForIdeaAction(wish({ photo: "/9j/" + "A".repeat(900_000) }))).toMatchObject({ ok: false });
    expect(state.asked).toEqual([]);
    await conceptActions.askForIdeaAction(wish({ photo: "/9j/4AAQSkZJRg==" }));
    expect(state.asked).toHaveLength(1);
  });
});

describe("who may do what", () => {
  it("lets only a signed-in customer in", async () => {
    const inputs: Record<string, unknown> = {
      saveConceptAction: look(),
      removeConceptAction: "a".repeat(24),
      askForIdeaAction: wish(),
      suitablePicturesAction: { themeId: "", eventTypeId: "", serviceIds: [] },
    };
    const all = conceptActions as unknown as Record<string, (input: unknown) => Promise<{ ok: boolean; error?: { code: string } }>>;
    expect(Object.keys(all).sort()).toEqual(Object.keys(inputs).sort());
    const codes = async () => new Set(await Promise.all(Object.entries(inputs).map(async ([name, input]) => (await all[name]!(input)).error?.code)));
    state.headers = new Headers();
    expect(await codes()).toEqual(new Set(["UNAUTHENTICATED"]));
    state.headers = await headersFor((await newVendor(owner, ["catering"])).email);
    expect(await codes()).toEqual(new Set(["NOT_FOUND"]));
    state.headers = await headersFor(OWNER.email, OWNER.password);
    expect(await codes()).toEqual(new Set(["NOT_FOUND"]));
  });
});
