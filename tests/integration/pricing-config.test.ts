import { beforeEach, describe, expect, it, vi } from "vitest";
import { fromRupees as rs } from "@/core/money";
import { price } from "@/core/pricing";
import { getPublicService, listPublicServices } from "@/modules/catalog/queries";
import { saveServicePriceAction } from "@/modules/catalog/actions";
import { servicePriceInput } from "@/modules/catalog/schema";
import { archiveServicePrice, saveServicePrice, setServiceStatus } from "@/modules/catalog/service";
import { saveCateringRatesAction, saveCateringTypesAction } from "@/modules/catering/actions";
import { CateringConfigVersion } from "@/modules/catering/model";
import {
  getCateringRatesForm,
  getCateringTypesForm,
  getCateringVersion,
  listCateringVersions,
  listPublicCateringTypes,
} from "@/modules/catering/queries";
import { cateringRatesInput, cateringTypesInput } from "@/modules/catering/schema";
import { saveCateringRates, saveCateringTypes } from "@/modules/catering/service";
import { saveDiscountAction, saveTaxAction, saveZoneAction } from "@/modules/pricing/actions";
import { getDiscountForm, getTaxForm, getZoneForm } from "@/modules/pricing/admin-queries";
import { getPricingConfig, listPublicZones } from "@/modules/pricing/queries";
import { type DiscountForm, discountInput, taxInput, type ZoneForm, zoneInput } from "@/modules/pricing/schema";
import { archiveZone, saveDiscount, saveTax, saveZone } from "@/modules/pricing/service";
import { headersFor, registerCustomer, registerVendor } from "../setup/auth";
import { dishId, fillCells, lastAudit, revision, rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

const state = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => state.headers, cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }) }));
vi.mock("next/cache", () => ({ refresh: () => undefined, updateTag: () => undefined }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

const TODAY = "2026-06-01";
let owner: TestOwner;
beforeEach(async () => {
  state.headers = new Headers();
  owner = await setupCatalogue();
});

describe("catering rates (§9.2)", () => {
  it("start with the ranges of the design and no rate at all (RATE-02)", async () => {
    const { catering, version } = await getPricingConfig(owner);
    expect(version).toBe("C1.P0");
    expect(catering.itemSlabs.map((s) => [s.min, s.max])).toEqual([[1, 6], [7, 10], [11, 14], [15, 18], [19, null]]);
    expect(catering.guestSlabs.map((s) => [s.min, s.max])).toEqual([[1, 99], [100, 199], [200, 499], [500, 799], [800, null]]);
    expect(Object.values(catering.types).every((t) => t.enabled && t.cells.length === 0)).toBe(true);
    expect((await listPublicCateringTypes(owner)).map((t) => t.fromPerPlate.status)).toEqual(Array(4).fill("ON_REQUEST"));
  });

  it("save as a new version and leave the old one readable (RATE-08)", async () => {
    const first = fillCells(await getCateringRatesForm(owner), "FOOD_ONLY", "400", "250");
    await saveCateringRates(owner, cateringRatesInput.parse({ ...first, note: "First rates" }));
    const opened = await getCateringRatesForm(owner);
    await saveCateringRates(owner, cateringRatesInput.parse(fillCells(opened, "FOOD_ONLY", "450", "250")));

    expect((await listCateringVersions(owner)).map((v) => [v.versionNo, v.note])).toEqual([
      [3, ""],
      [2, "First rates"],
      [1, "Starting ranges, no rates yet"],
    ]);
    expect((await getCateringVersion(owner, 2))!.rates.cells.FOOD_ONLY[0]!.price).toBe("400");
    expect((await getCateringVersion(owner, 1))!.rates.cells.FOOD_ONLY).toEqual([]);
    expect(await getCateringVersion(owner, 99)).toBeNull();
    const config = await getPricingConfig(owner);
    expect(config.version).toBe("C3.P2");
    expect(config.catering.types.FOOD_ONLY.cells).toHaveLength(25);
    expect((await listPublicCateringTypes(owner))[0]).toEqual({ type: "FOOD_ONLY", fromPerPlate: { status: "PRICED", total: rs(450) } });
    await expect(CateringConfigVersion.updateOne({ versionNo: 2 }, { $set: { note: "x" } })).rejects.toThrow(/append-only/);
  });

  it("write old and new amounts to the change log, and only the cells that changed (SEC-09)", async () => {
    await saveCateringRates(owner, cateringRatesInput.parse(fillCells(await getCateringRatesForm(owner), "COMPLETE", "700")));
    const form = await getCateringRatesForm(owner);
    form.cells.COMPLETE[0]!.price = "650";
    await saveCateringRates(owner, cateringRatesInput.parse(form));
    expect(await lastAudit("catering_rates.changed")).toMatchObject({
      category: "pricing",
      entityId: "3",
      changes: [{ field: "Complete catering 1–6 items, 1–99 guests: pricePaise", from: rs(700), to: rs(650) }],
    });
  });

  it("are refused when someone else saved in between, also at the same moment (IMP-15)", async () => {
    const opened = cateringRatesInput.parse(fillCells(await getCateringRatesForm(owner), "FOOD_ONLY", "400"));
    const results = await Promise.allSettled([saveCateringRates(owner, opened), saveCateringRates(owner, opened)]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { code: "CONFLICT" } });
    await expect(saveCateringRates(owner, opened)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await CateringConfigVersion.countDocuments({})).toBe(2);
  });

  it.each([
    ["a gap", [["1", "6"], ["8", ""]], "itemSlabs.1.min"],
    ["an overlap", [["1", "6"], ["5", ""]], "itemSlabs.1.min"],
    ["an inverted range", [["1", "6"], ["7", "3"]], "itemSlabs.1.max"],
    ["a start after 1", [["2", ""]], "itemSlabs.0.min"],
    ["a closed end", [["1", "6"]], "itemSlabs.0.max"],
    ["no range", [], "itemSlabs.0.min"],
  ])("refuse %s in the ranges (RATE-03)", async (_, rows, field) => {
    const form = await getCateringRatesForm(owner);
    form.itemSlabs = rows.map(([min, max], i) => ({ key: `x${i}`, min: min!, max: max! }));
    const parsed = cateringRatesInput.safeParse(form);
    expect(parsed.error?.issues.map((i) => i.path.join("."))).toContain(field);
  });

  it("refuse a cell of a range that does not exist, and the same cell twice", async () => {
    const form = fillCells(await getCateringRatesForm(owner), "FOOD_ONLY", "400");
    const cell = form.cells.FOOD_ONLY[0]!;
    expect(cateringRatesInput.safeParse({ ...form, cells: { ...form.cells, FOOD_ONLY: [cell, cell] } }).success).toBe(false);
    expect(cateringRatesInput.safeParse({ ...form, cells: { ...form.cells, FOOD_ONLY: [{ ...cell, itemSlabKey: "gone" }] } }).success).toBe(false);
    expect(cateringRatesInput.safeParse({ ...form, cells: { ...form.cells, FOOD_ONLY: [{ ...cell, itemSlabKey: "ANY" }] } }).success).toBe(true);
  });
});

describe("what each catering type covers (§9.3)", () => {
  it("keeps the rates when only the parts change, and the other way round", async () => {
    await saveCateringRates(owner, cateringRatesInput.parse(fillCells(await getCateringRatesForm(owner), "FOOD_SERVING", "480")));
    const form = await getCateringTypesForm(owner);
    form.types.FOOD_SERVING.servingMode = "separate";
    form.types.FOOD_SERVING.components.serving_staff.rule = rule({ type: "PER_N_GUESTS", perNGuests: "25", price: "800" });
    await saveCateringTypes(owner, cateringTypesInput.parse(form));
    const config = await getPricingConfig(owner);
    expect(config.catering.types.FOOD_SERVING).toMatchObject({ servingMode: "separate" });
    expect(config.catering.types.FOOD_SERVING.cells).toHaveLength(25);
    const change = (await lastAudit("catering_types.changed"))!;
    expect(change.changes.map((c) => c.field)).toEqual(["Food and serving serving", "Food and serving serving staff price rule"]);
  });

  it("never lets Food Only include serving", async () => {
    const form = await getCateringTypesForm(owner);
    form.types.FOOD_ONLY.components.serving_staff.mode = "included";
    expect(cateringTypesInput.safeParse(form).success).toBe(false);
  });
});

describe("service prices (SRV-04 to SRV-07)", () => {
  const save = async (over: Parameters<typeof servicePrice>[1], slug = "mandap") =>
    saveServicePrice(owner, servicePriceInput.parse(servicePrice(await serviceId(slug), over)));

  it("make the public From price real, and leave the others on request", async () => {
    await save({ rule: rule({ type: "FIXED", price: "20,000" }), additional: "500", additionalLabelEn: "Delivery" });
    await save({ kind: "other", nameEn: "Small", rule: rule({ type: "FIXED", price: "12000" }) });
    await save({ kind: "option", nameEn: "Extra flowers", rule: rule({ type: "PER_UNIT", price: "100" }) });
    const service = (await getPublicService(owner, "decoration", "mandap"))!;
    expect(service.fromPrice).toEqual({ status: "PRICED", total: rs(12_000) });
    expect(service.prices.map((p) => p.price)).toEqual([
      { status: "PRICED", total: rs(20_500) },
      { status: "PRICED", total: rs(12_000) },
    ]);
    expect(service.additionalOptions).toMatchObject([{ name: { en: "Extra flowers", bn: "Extra flowers" }, unit: "PER_UNIT" }]);
    const others = (await listPublicServices(owner)).filter((s) => s.slug !== "mandap");
    expect(others.every((s) => s.fromPrice.status === "ON_REQUEST")).toBe(true);

    const mandap = await serviceId("mandap");
    const result = price(await getPricingConfig(owner), { guests: 100, today: TODAY, services: [{ serviceId: mandap }] });
    expect(result).toMatchObject({ status: "PRICED", totalPaise: rs(20_500) });
  });

  it("have exactly one main price at any time", async () => {
    const first = await save({ kind: "other", nameEn: "A", rule: rule({ type: "FIXED", price: "10" }) });
    const second = await save({ kind: "main", rule: rule({ type: "FIXED", price: "20" }) });
    const mains = async () => {
      const { rules } = (await getPricingConfig(owner)).services[await serviceId("mandap")]!;
      return rules.filter((r) => r.isDefault).map((r) => r.id);
    };
    expect(await mains()).toEqual([second]);
    await expect(archiveServicePrice(owner, second)).rejects.toMatchObject({ messageKey: "pricing.errors.defaultNeeded" });
    await archiveServicePrice(owner, first);
    await archiveServicePrice(owner, second);
    expect(await mains()).toEqual([]);
  });

  it("do not keep an amount that the chosen kind of price does not use", async () => {
    await save({ rule: rule({ type: "ON_REQUEST", price: "500", cost: "300" }), vendorRate: "200" });
    const { rules } = (await getPricingConfig(owner)).services[await serviceId("mandap")]!;
    expect(rules[0]).toMatchObject({ type: "ON_REQUEST", sellingPaise: null });
  });

  it("disappear with an archived service, which the engine reports", async () => {
    await save({ rule: rule({ type: "FIXED", price: "20000" }) });
    const mandap = await serviceId("mandap");
    await setServiceStatus(owner, mandap, "archived");
    const result = price(await getPricingConfig(owner), { guests: 100, today: TODAY, services: [{ serviceId: mandap }] });
    expect(result.issues).toMatchObject([{ code: "ITEM_UNAVAILABLE", ref: mandap }]);
    expect(result.totalPaise).toBeNull();
  });
});

const zone = (over: Partial<ZoneForm> = {}): ZoneForm => ({
  id: "",
  version: 0,
  nameEn: "South Kolkata",
  nameBn: "দক্ষিণ কলকাতা",
  localities: [{ en: "Gariahat", bn: "গড়িয়াহাট" }],
  pinCodes: "700019, 700029 700019",
  transport: rule(),
  showPublicly: true,
  active: true,
  ...over,
});
const offer = (over: Partial<DiscountForm> = {}): DiscountForm => ({
  id: "",
  version: 0,
  nameEn: "Season offer",
  nameBn: "",
  kind: "percent",
  percent: "10",
  amount: "",
  cap: "500",
  minOrder: "",
  validFrom: "",
  validTo: "",
  eventTypeIds: [],
  active: true,
  ...over,
});

describe("zones, offers and tax (§9.4)", () => {
  it("a zone without a rule makes only transport on request; a public one is on the website", async () => {
    await saveCateringRates(owner, cateringRatesInput.parse(fillCells(await getCateringRatesForm(owner), "FOOD_ONLY", "400")));
    const id = await saveZone(owner, zoneInput.parse(zone()));
    await saveZone(owner, zoneInput.parse(zone({ nameEn: "Hidden area", showPublicly: false })));
    expect(await listPublicZones(owner)).toMatchObject([
      { slug: "south-kolkata", localities: [{ en: "Gariahat", bn: "গড়িয়াহাট" }], pinCodes: ["700019", "700029"] },
    ]);
    const catering = { type: "FOOD_ONLY" as const, guests: 100, menu: [{ key: "a", rule: "single" as const, dishIds: [await dishId("coffee")] }] };
    const run = async () => price(await getPricingConfig(owner), { guests: 100, today: TODAY, zoneId: id, catering });
    expect(await run()).toMatchObject({ status: "PARTIAL", totalPaise: rs(40_000) });
    const form = (await getZoneForm(owner, id))!;
    await saveZone(owner, zoneInput.parse({ ...form, transport: rule({ type: "FIXED", price: "2500" }) }));
    expect(await run()).toMatchObject({ status: "PRICED", totalPaise: rs(42_500) });
    await archiveZone(owner, id);
    expect(await listPublicZones(owner)).toEqual([]);
    expect(await getZoneForm(owner, id)).toBeNull();
  });

  it("an offer lowers the price, with its cap", async () => {
    const mandap = await serviceId("mandap");
    await saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "20000" }) })));
    const id = await saveDiscount(owner, discountInput.parse(offer()));
    const total = async () => price(await getPricingConfig(owner), { guests: 1, today: TODAY, services: [{ serviceId: mandap }] }).totalPaise;
    expect(await total()).toBe(rs(19_500));
    await saveDiscount(owner, discountInput.parse({ ...(await getDiscountForm(owner, id))!, active: false }));
    expect(await total()).toBe(rs(20_000));
  });

  it.each([
    [{ percent: "" }, "percent"],
    [{ percent: "0" }, "percent"],
    [{ percent: "101" }, "percent"],
    [{ kind: "fixed" as const, amount: "" }, "amount"],
    [{ validFrom: "2026-05-02", validTo: "2026-05-01" }, "validTo"],
  ])("refuses the offer %j", (over, field) => {
    expect(discountInput.safeParse(offer(over)).error?.issues.map((i) => i.path.join("."))).toEqual([field]);
  });

  it("tax is off until the owner turns it on, and then needs a rate (A-7)", async () => {
    const form = await getTaxForm(owner);
    expect(form).toMatchObject({ enabled: false, rate: "" });
    expect(taxInput.safeParse({ ...form, enabled: true }).success).toBe(false);
    await saveTax(owner, taxInput.parse({ ...form, enabled: true, rate: "5", labelEn: "GST 5%" }));
    expect((await getPricingConfig(owner)).tax).toEqual({ enabled: true, rateBp: 500, pricesIncludeTax: false, label: { en: "GST 5%", bn: "GST 5%" } });
    await expect(saveTax(owner, taxInput.parse(form))).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

it("every price change raises the revision once and is in the change log (D-017)", async () => {
  const mandap = await serviceId("mandap");
  const steps: [string, () => Promise<unknown>][] = [
    ["service_price.added", () => saveServicePrice(owner, servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "1" }) })))],
    ["discount.added", () => saveDiscount(owner, discountInput.parse(offer()))],
    ["service_area.added", () => saveZone(owner, zoneInput.parse(zone()))],
    ["tax.changed", async () => saveTax(owner, taxInput.parse({ ...(await getTaxForm(owner)), rate: "5" }))],
    ["catering_types.changed", async () => saveCateringTypes(owner, cateringTypesInput.parse(await getCateringTypesForm(owner)))],
  ];
  for (const [i, [action, run]] of steps.entries()) {
    await run();
    expect(await revision(owner), action).toBe(i + 1);
    expect(await lastAudit(action), action).toMatchObject({ category: "pricing", actorRole: "owner" });
  }
});

it("lets nobody but the owner change a price (SEC-01, FOOD-05)", async () => {
  const [customer, vendor] = [await registerCustomer(owner), await registerVendor(owner)];
  const rates = fillCells(await getCateringRatesForm(owner), "FOOD_ONLY", "1");
  const [types, tax, mandap] = [await getCateringTypesForm(owner), await getTaxForm(owner), await serviceId("mandap")];
  for (const headers of [new Headers(), await headersFor(customer.email), await headersFor(vendor.email)]) {
    state.headers = headers;
    const results = await Promise.all([
      saveCateringRatesAction(rates),
      saveCateringTypesAction(types),
      saveServicePriceAction(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "1" }) })),
      saveZoneAction(zone()),
      saveDiscountAction(offer()),
      saveTaxAction(tax),
    ]);
    expect(results.map((r) => r.ok)).toEqual(Array(6).fill(false));
    for (const r of results) expect(["UNAUTHENTICATED", "NOT_FOUND"]).toContain(r.ok ? "" : r.error.code);
  }
  expect((await getPricingConfig(owner)).version).toBe("C1.P0");
});
