import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { isAppError } from "@/core/errors";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { getCateringRatesForm } from "@/modules/catering/queries";
import { cateringRatesInput } from "@/modules/catering/schema";
import { saveCateringRates } from "@/modules/catering/service";
import { EventPlan } from "@/modules/events/model";
import { getCateringDraft, getPackageDraft, listPlanDrafts } from "@/modules/events/queries";
import { deletePlanDraft, keepPackageDraft, refreshPackageDraft, saveCateringDraft, savePackageDraft } from "@/modules/events/service";
import { emptyDraft, type PlanDraft } from "@/modules/menus/draft";
import { getPackageRecord, listPackages } from "@/modules/packages/admin-queries";
import { draftFromBase } from "@/modules/packages/base";
import { Package } from "@/modules/packages/model";
import { getPackageToCustomise, getPublicPackage, listPublicPackages } from "@/modules/packages/queries";
import { type PackageForm, packageInput } from "@/modules/packages/schema";
import { duplicatePackage, savePackage, seedPackages, setPackageStatus } from "@/modules/packages/service";
import { Theme } from "@/modules/themes/model";
import { listThemeChoices } from "@/modules/themes/queries";
import { ensureThemes } from "@/modules/themes/service";
import { draftMenu, formSections, newCustomer, offerPackage, plainDishes, saveInput, setTestRates } from "../setup/packages";
import { fillCells, lastAudit, rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let owner: TestOwner;
let me: ReturnType<typeof newCustomer>;
let other: typeof me;
let dishes: string[];

beforeAll(async () => {
  owner = await setupCatalogue();
  await EventPlan.init();
  [me, other] = [newCustomer(owner), newCustomer(owner)];
  await setTestRates(owner);
  dishes = await plainDishes(owner, 14);
});
beforeEach(async () => {
  await EventPlan.collection.deleteMany({});
  await Package.collection.deleteMany({ slug: { $ne: "catering-base-package" } });
});

const code = (work: Promise<unknown>) => work.then(() => "ok", (e) => (isAppError(e) ? e.code : String(e)));

/** The package of requirements §9.7, cases 12 and 13. */
const example = (over: Partial<PackageForm> = {}) =>
  offerPackage(owner, { cateringType: "FOOD_SERVING", guests: "300", basePrice: "135000", sections: formSections(dishes.slice(0, 10)), ...over });
const own = async (id: string, change: Partial<PlanDraft> = {}): Promise<PlanDraft> => {
  const slug = (await Package.findById(id).lean())!.slug;
  return { ...draftFromBase((await getPackageToCustomise(owner, slug))!.copy.base), ...change };
};
async function change(id: string, over: Partial<PackageForm>): Promise<void> {
  const { form } = (await getPackageRecord(owner, id))!;
  await savePackage(owner, packageInput.parse({ ...form, ...over }));
}

describe("prices of a customer's own version (§9.7)", () => {
  it("costs exactly the base price while nothing is changed", async () => {
    const id = await example();
    const saved = await savePackageDraft(me, id, saveInput(await own(id)));
    expect(saved.price).toMatchObject({ status: "PRICED", totalPaise: 13_500_000 });
  });

  it("case 12: 14 dishes and 350 guests make ₹1,93,000", async () => {
    const id = await example();
    const saved = await savePackageDraft(me, id, saveInput(await own(id, { sections: draftMenu(dishes), guests: 350 })));
    expect(saved.price).toMatchObject({ status: "PRICED", totalPaise: 19_300_000 });
    const again = await getPackageDraft(me, saved.id);
    expect(again?.record.price?.totalPaise).toBe(19_300_000);
  });

  it("case 13: complete catering as well makes ₹2,17,500", async () => {
    const id = await example();
    const draft = await own(id, { sections: draftMenu(dishes), guests: 350, cateringType: "COMPLETE" });
    expect((await savePackageDraft(me, id, saveInput(draft))).price).toMatchObject({ status: "PRICED", totalPaise: 21_750_000 });
  });

  it("the browser cannot choose the price (PRC-02)", async () => {
    const id = await example();
    const saved = await savePackageDraft(me, id, saveInput(await own(id), { shown: { status: "PRICED", totalPaise: 100 } }));
    expect(saved).toMatchObject({ priceChanged: true, price: { totalPaise: 13_500_000 } });
  });

  it("has no price outside the number of guests it is offered for", async () => {
    const id = await example({ minGuests: "200", maxGuests: "400" });
    expect((await savePackageDraft(me, id, saveInput(await own(id, { guests: 150 })))).price).toBeNull();
    expect((await savePackageDraft(me, id, saveInput(await own(id, { guests: 400 })))).price?.totalPaise).toBeGreaterThan(13_500_000);
  });
});

describe("the package itself is never changed (PKG-06)", () => {
  it("stays the same, byte for byte, through every change a customer makes", async () => {
    const id = await example();
    const before = await Package.collection.findOne({ slug: (await Package.findById(id).lean())!.slug });
    const saved = await savePackageDraft(me, id, saveInput(await own(id, { sections: draftMenu(dishes), guests: 350, name: "Ours" })));
    await savePackageDraft(me, id, saveInput(await own(id, { guests: 500, notes: "Less spice" }), { id: saved.id, version: saved.version }));
    await deletePlanDraft(me, saved.id);
    expect(await Package.collection.findOne({ _id: before!._id })).toEqual(before);
  });

  it("tells the customer about an update; keeping leaves everything, until the next update", async () => {
    const id = await example();
    const saved = await savePackageDraft(me, id, saveInput(await own(id, { guests: 350 })));
    expect((await getPackageDraft(me, saved.id))?.news).toBe("none");
    await change(id, { descriptionEn: "Only new words" });
    expect((await getPackageDraft(me, saved.id))?.news, "words alone are no news").toBe("none");

    await change(id, { basePrice: "150000" });
    const told = (await getPackageDraft(me, saved.id))!;
    expect(told.news).toBe("updated");
    expect(told.copy.basePricePaise, "still the copy").toBe(13_500_000);
    await keepPackageDraft(me, saved.id);
    expect(await getPackageDraft(me, saved.id)).toMatchObject({ news: "none", copy: { basePricePaise: 13_500_000 } });
    await change(id, { basePrice: "160000" });
    expect((await getPackageDraft(me, saved.id))?.news).toBe("updated");
  });

  it("refreshing takes over what is new and keeps the customer's own changes", async () => {
    const mandap = await serviceId("mandap");
    const id = await example();
    const saved = await savePackageDraft(me, id, saveInput(await own(id, { guests: 350, notes: "Near the stage" })));
    await change(id, {
      basePrice: "150000",
      guests: "250",
      sections: formSections(dishes.slice(0, 9)),
      services: [{ serviceId: mandap, ruleId: "", qty: "", required: true }],
    });
    await refreshPackageDraft(me, saved.id);
    const { record, news, copy } = (await getPackageDraft(me, saved.id))!;
    expect(news).toBe("none");
    expect(copy.basePricePaise).toBe(15_000_000);
    expect(record.draft).toMatchObject({ guests: 350, notes: "Near the stage", services: [{ serviceId: mandap }] });
    expect(record.draft.sections[0]!.slots).toHaveLength(9);
  });

  it("a package that is no longer offered keeps the customer's version, but nobody can start from it", async () => {
    const id = await example();
    const saved = await savePackageDraft(me, id, saveInput(await own(id)));
    const draft = await own(id);
    await setPackageStatus(owner, id, "inactive");
    expect((await getPackageDraft(me, saved.id))?.news).toBe("gone");
    expect(await code(savePackageDraft(me, id, saveInput({ ...draft, guests: 310 }, { id: saved.id, version: 0 })))).toBe("ok");
    expect(await code(savePackageDraft(other, id, saveInput(draft)))).toBe("NOT_FOUND");
    expect(await code(refreshPackageDraft(me, saved.id))).toBe("NOT_FOUND");
  });
});

describe("what a package does not let you change is refused by the server (PKG-04)", () => {
  const parts = { menu: true, premium: true, cateringType: true, guests: true, services: true, decorationTheme: true };

  it.each([
    ["menu", () => ({ sections: draftMenu(dishes.slice(0, 11)) })],
    ["cateringType", () => ({ cateringType: "COMPLETE" as const })],
    ["guests", () => ({ guests: 301 })],
    ["decorationTheme", () => ({ themeId: "a".repeat(24) })],
  ])("%s", async (part, over) => {
    const id = await example({ parts: { ...parts, [part]: false } });
    expect(await code(savePackageDraft(me, id, saveInput(await own(id))))).toBe("ok");
    expect(await code(savePackageDraft(me, id, saveInput(await own(id, over()))))).toBe("VALIDATION");
  });

  it("services, and the ones that are always included", async () => {
    const [mandap, stage] = [await serviceId("mandap"), await serviceId("stage-decoration")];
    const services = [{ serviceId: mandap, ruleId: "", qty: "", required: true }];
    const open = await example({ services });
    expect(await code(savePackageDraft(me, open, saveInput(await own(open, { services: [] }))))).toBe("VALIDATION");
    const more = [mandap, stage].map((s) => ({ serviceId: s, ruleId: "", qty: null }));
    expect(await code(savePackageDraft(me, open, saveInput(await own(open, { services: more }))))).toBe("ok");
    const fixed = await example({ nameEn: "Fixed", services, parts: { ...parts, services: false } });
    expect(await code(savePackageDraft(me, fixed, saveInput(await own(fixed, { services: more }))))).toBe("VALIDATION");
  });
});

describe("the theme of the decoration (PKG-05)", () => {
  it("is kept with the plan, changes no price, and must be one of ours", async () => {
    await ensureThemes(owner);
    const [first, second] = await listThemeChoices(owner, "");
    const id = await example();
    const saved = await savePackageDraft(me, id, saveInput(await own(id, { themeId: first!.id })));
    expect(saved.price?.totalPaise).toBe(13_500_000);
    expect((await getPackageDraft(me, saved.id))?.record.draft.themeId).toBe(first!.id);
    expect(await code(savePackageDraft(me, id, saveInput(await own(id, { themeId: "a".repeat(24) }))))).toBe("VALIDATION");

    // A theme the owner hides stays with the plans that have it, and is offered to nobody else.
    await Theme.updateOne({ _id: first!.id }, { $set: { active: false } });
    try {
      const ids = async (chosen: string) => (await listThemeChoices(owner, chosen)).map((c) => c.id);
      expect(await ids("")).not.toContain(first!.id);
      expect(await ids(second!.id)).not.toContain(first!.id);
      expect(await ids(first!.id)).toContain(first!.id);
      const again = await own(id, { themeId: first!.id, guests: 310 });
      expect(await code(savePackageDraft(me, id, saveInput(again, { id: saved.id, version: saved.version })))).toBe("ok");
    } finally {
      await Theme.updateOne({ _id: first!.id }, { $set: { active: true } });
    }
  });
});

describe("somebody else's plan does not exist (SEC-02)", () => {
  it("cannot be read, saved, refreshed, kept or deleted", async () => {
    const id = await example();
    const mine = await savePackageDraft(me, id, saveInput(await own(id)));
    const catering = await saveCateringDraft(me, saveInput(emptyDraft({ guests: 100, sections: draftMenu(dishes.slice(0, 8)) })));
    await change(id, { basePrice: "150000" });
    expect(await getPackageDraft(other, mine.id)).toBeNull();
    expect(await getCateringDraft(other, catering.id)).toBeNull();
    expect(await listPlanDrafts(other)).toEqual([]);
    const draft = await own(id);
    for (const attempt of [
      () => savePackageDraft(other, id, saveInput(draft, { id: mine.id })),
      () => saveCateringDraft(other, saveInput(draft, { id: catering.id })),
      () => refreshPackageDraft(other, mine.id),
      () => keepPackageDraft(other, mine.id),
      () => deletePlanDraft(other, mine.id),
      // and one kind of plan is never saved as the other
      () => saveCateringDraft(me, saveInput(draft, { id: mine.id })),
      () => savePackageDraft(me, id, saveInput(draft, { id: catering.id })),
    ]) {
      expect(await code(attempt())).toBe("NOT_FOUND");
    }
    expect((await listPlanDrafts(me)).map((p) => p.kind).sort()).toEqual(["catering", "package"]);
  });
});

describe("catering on its own (PKG-02)", () => {
  it.each([
    ["FOOD_ONLY", 4_000_000],
    ["SERVING_ONLY", 900_000],
    ["FOOD_SERVING", 4_800_000],
    ["COMPLETE", 5_500_000],
  ] as const)("%s is saved and opened again with the same price", async (cateringType, total) => {
    const draft = emptyDraft({ cateringType, guests: 100, sections: draftMenu(dishes.slice(0, 8)), eventDate: "2027-01-20", notes: "Two lines\nof text" });
    const saved = await saveCateringDraft(me, saveInput(draft));
    expect(saved.price).toMatchObject({ status: "PRICED", totalPaise: total });
    expect(await getCateringDraft(me, saved.id)).toMatchObject({ draft, price: { totalPaise: total } });
  });

  it("leaves out services that were sent along", async () => {
    const services = [{ serviceId: await serviceId("mandap"), ruleId: "", qty: null }];
    const saved = await saveCateringDraft(me, saveInput(emptyDraft({ guests: 100, sections: draftMenu(dishes.slice(0, 8)), services })));
    expect((await getCateringDraft(me, saved.id))?.draft.services).toEqual([]);
  });
});

describe("the owner's packages", () => {
  it("seeds one Catering Base Package, without a price and not on the website, and never twice", async () => {
    expect(await seedPackages(owner)).toBe(0);
    const [base] = (await listPackages(owner, null)).filter((p) => p.name === "Catering Base Package");
    expect(base).toMatchObject({ status: "draft", pricePaise: null });
    const record = (await getPackageRecord(owner, base!.id))!;
    expect(record.form.services).toEqual([]);
    expect(record.isCateringBase).toBe(true);
    expect(await listPublicPackages(owner)).toEqual([]);
  });

  it("warns below cost, also when an offer is what brings the price down (PKG-07)", async () => {
    const mandap = await serviceId("mandap");
    await saveServicePrice(
      owner,
      servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "20000", cost: "15000" }) })),
    );
    const services = [{ serviceId: mandap, ruleId: "", qty: "", required: false }];
    const low = await example({ basePrice: "10000", services });
    const high = await example({ nameEn: "High", basePrice: "160000", services });
    expect((await getPackageRecord(owner, low))?.check).toMatchObject({ belowCost: true, costPaise: 1_500_000, costComplete: false });
    expect((await getPackageRecord(owner, high))?.check.belowCost).toBe(false);
    // Nothing is said about a package without a price.
    await change(low, { basePrice: "" });
    expect((await getPackageRecord(owner, low))?.check.belowCost).toBe(false);
  });

  it("uses a special rate for more guests as well (D-033), once the normal rate is known", async () => {
    // Normal rate for 10 dishes and 300 guests, food and serving: 400 + 80 − 20 = 460.
    const id = await example({ specialPerPlate: "450" });
    // 50 guests more at 450
    expect((await savePackageDraft(me, id, saveInput(await own(id, { guests: 350 })))).price?.totalPaise).toBe(13_500_000 + 50 * 45_000);
    await saveCateringRates(owner, cateringRatesInput.parse(fillCells(await getCateringRatesForm(owner), "FOOD_SERVING", "")));
    await change(id, { featured: true });
    expect((await getPackageRecord(owner, id))?.specialRateWaits).toBe(true);
    await setTestRates(owner);
  });

  it("copies as a draft, archives, and logs names instead of ids", async () => {
    const id = await example({ services: [{ serviceId: await serviceId("mandap"), ruleId: "", qty: "", required: true }] });
    const slug = (await Package.findById(id).lean())!.slug;
    expect(await getPublicPackage(owner, slug)).toMatchObject({ slug, price: { totalPaise: 13_500_000 }, services: [{ required: true }] });
    const copy = (await getPackageRecord(owner, await duplicatePackage(owner, id)))!;
    expect(copy).toMatchObject({ status: "draft", isCateringBase: false, form: { nameEn: "Test package (copy)", basePrice: "1,35,000" } });
    const log = JSON.stringify(await lastAudit("package.added"));
    expect(log).toContain("Mandap");
    await setPackageStatus(owner, id, "archived");
    expect(await getPublicPackage(owner, slug)).toBeNull();
  });

  it("gives a renamed draft the address of its new name, and keeps it once customers can have the link", async () => {
    const slugOf = async (id: string) => (await Package.findById(id).lean())!.slug;
    const copy = await duplicatePackage(owner, await example({ nameEn: "Garden dinner" }));
    expect(await slugOf(copy)).toBe("garden-dinner-copy");
    await change(copy, { nameEn: "Terrace dinner" });
    expect(await slugOf(copy)).toBe("terrace-dinner");
    await setPackageStatus(owner, copy, "active");
    await change(copy, { nameEn: "Roof dinner" });
    await setPackageStatus(owner, copy, "inactive");
    await change(copy, { nameEn: "River dinner" });
    expect(await slugOf(copy)).toBe("terrace-dinner");

    // The seed knows its own package by its address, so a new name must not bring it back a second time.
    const base = String((await Package.findOne({ isCateringBase: true }).lean())!._id);
    await change(base, { nameEn: "Our catering" });
    expect(await seedPackages(owner)).toBe(0);
    await change(base, { nameEn: "Catering Base Package" });
  });

  it("needs a menu before it goes on the website, and refuses things of another business", async () => {
    const empty = await savePackage(owner, packageInput.parse({ ...(await getPackageRecord(owner, await example()))!.form, id: "", nameEn: "Empty", sections: [] }));
    expect(await code(setPackageStatus(owner, empty, "active"))).toBe("VALIDATION");
    const { form } = (await getPackageRecord(owner, empty))!;
    expect(await code(savePackage(owner, packageInput.parse({ ...form, addOnIds: ["a".repeat(24)] })))).toBe("NOT_FOUND");
    expect(await code(savePackage(owner, packageInput.parse({ ...form, version: 99 })))).toBe("CONFLICT");
  });
});
