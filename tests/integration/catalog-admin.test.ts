import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { price } from "@/core/pricing";
import type { StorageProvider } from "@/lib/storage";
import {
  archiveCategoryAction,
  saveCategoryAction,
  saveServiceAction,
  setServiceStatusAction,
} from "@/modules/catalog/actions";
import { getCategoryRecord, getServiceRecord, listCategoryTree, listServices } from "@/modules/catalog/admin-queries";
import { EventType, Service } from "@/modules/catalog/model";
import { getPublicService, listPublicCategories, listPublicServices, listServiceReplacements } from "@/modules/catalog/queries";
import { categoryInput, serviceInput } from "@/modules/catalog/schema";
import {
  addServiceImage,
  archiveCategory,
  makeMainServiceImage,
  moveCategory,
  removeServiceImage,
  restoreCategory,
  saveCategory,
  saveService,
  setServiceStatus,
} from "@/modules/catalog/service";
import { getDishRecord, listDishCategories, listDishes, listDishOptions } from "@/modules/food/admin-queries";
import { DISH_CATEGORY_KEYS } from "@/modules/food/constants";
import { MenuCategory, MenuItem } from "@/modules/food/model";
import { bulkDishInput, dishInput } from "@/modules/food/schema";
import {
  archiveDishCategory,
  bulkEditDishes,
  exportDishes,
  importDishes,
  quickAddDish,
  saveDish,
  setDishArchived,
  setDishImage,
} from "@/modules/food/service";
import { MediaAsset } from "@/modules/media/model";
import { startUpload } from "@/modules/media/service";
import { getMenuTemplateRecord, listMenuTemplates } from "@/modules/menus/admin-queries";
import { menuTemplateInput } from "@/modules/menus/schema";
import { duplicateMenuTemplate, saveMenuTemplate, setMenuStatus } from "@/modules/menus/service";
import { getPricingConfig } from "@/modules/pricing/queries";
import { discountInput, zoneInput } from "@/modules/pricing/schema";
import { saveDiscount, saveZone } from "@/modules/pricing/service";
import { AuditLog } from "@/modules/system/model";
import { readableChanges } from "@/modules/system/readable";
import { headersFor, registerCustomer } from "../setup/auth";
import { dishId, lastAudit, revision, rule, serviceId, setupCatalogue, type TestOwner } from "../setup/pricing";

const state = vi.hoisted(() => ({ headers: new Headers(), storage: null as unknown }));
vi.mock("next/headers", () => ({ headers: async () => state.headers, cookies: async () => ({ set: () => {}, toString: () => state.headers.get("cookie") ?? "" }) }));
vi.mock("next/cache", () => ({ refresh: () => undefined, updateTag: () => undefined }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);
vi.mock("@/lib/storage", async (original) => ({ ...(await original<object>()), getStorage: () => state.storage }));

let owner: TestOwner;
let root: string;
let storage: StorageProvider;
beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "sd-catalog-"));
  const { createLocalProvider } = await import("@/lib/storage/local");
  storage = createLocalProvider({ root, secret: "s" });
  state.storage = storage;
});
afterAll(async () => rm(root, { recursive: true, force: true }));
beforeEach(async () => {
  state.headers = new Headers();
  owner = await setupCatalogue();
});

const category = (over: object = {}) =>
  categoryInput.parse({ id: "", parentId: "", version: 0, nameEn: "Stage & Lights", nameBn: "মঞ্চ", summaryEn: "", summaryBn: "", active: true, ...over });
const treeId = async (name: string) => (await listCategoryTree(owner)).find((c) => c.name === name)!.id;

describe("categories (SRV-01)", () => {
  it("can be added, with subcategories, and shown at once under a readable address", async () => {
    const id = await saveCategory(owner, category());
    await saveCategory(owner, category({ parentId: id, nameEn: "Truss" }));
    const again = await saveCategory(owner, category());
    const shown = (await listPublicCategories(owner)).slice(-2);
    expect(shown).toMatchObject([
      { slug: "stage-lights", name: { bn: "মঞ্চ" }, subcategories: [{ slug: "truss" }], illustrationKey: null },
      { slug: "stage-lights-2", subcategories: [] },
    ]);
    const sub = (await listCategoryTree(owner)).find((c) => c.id === id)!.children[0]!;
    await expect(saveCategory(owner, category({ parentId: sub.id })), "only two levels").rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await getCategoryRecord(owner, again))!.empty).toBe(true);
  });

  it("move one place at a time and stop at the ends", async () => {
    const names = async () => (await listCategoryTree(owner)).slice(0, 3).map((c) => c.name);
    const id = await treeId("Decoration");
    await moveCategory(owner, { id, direction: "up" });
    expect(await names()).toEqual(["Decoration", "Catering", "Lighting"]);
    await moveCategory(owner, { id, direction: "up" });
    expect(await names()).toEqual(["Decoration", "Catering", "Lighting"]);
    await moveCategory(owner, { id, direction: "down" });
    expect(await names()).toEqual(["Catering", "Decoration", "Lighting"]);
  });

  it("are archived only when empty, and can come back", async () => {
    await expect(archiveCategory(owner, await treeId("Decoration"))).rejects.toMatchObject({ messageKey: "pricing.errors.categoryInUse" });
    const id = await treeId("Lighting");
    await archiveCategory(owner, id);
    expect((await listPublicCategories(owner)).map((c) => c.slug)).not.toContain("lighting");
    await restoreCategory(owner, id);
    expect((await getCategoryRecord(owner, id))!.active, "back, but hidden until the owner shows it").toBe(false);
  });
});

/** A photo as a phone makes it, with the place where it was taken. */
const phonePhoto = () =>
  sharp({ create: { width: 60, height: 40, channels: 3, background: "#123D32" } })
    .withExifMerge({
      IFD0: { Make: "TestPhone" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "22/1 34/1 21/1", GPSLongitudeRef: "E", GPSLongitude: "88/1 21/1 50/1" },
    })
    .jpeg()
    .toBuffer();
async function upload(purpose: "service" | "dish") {
  const body = await phonePhoto();
  expect(body.includes("TestPhone"), "the test photo carries details").toBe(true);
  const media = { ...owner, ownerKind: "business" as const, ownerId: owner.businessId };
  const { assetId } = await startUpload(media, { purpose, name: "a.jpg", type: "image/jpeg", size: body.length });
  const asset = (await MediaAsset.findById(assetId).lean())!;
  expect(asset.visibility, "the original can carry a place").toBe("private");
  await storage.put(body, { key: asset.key, contentType: "image/jpeg", visibility: "private" });
  return { id: new Types.ObjectId(assetId), key: asset.key };
}
/** The picture is public without any trace of the phone, and the original is gone. Returns its key. */
async function expectClean(pictureId: unknown, originalKey: string): Promise<string> {
  const picture = (await MediaAsset.findById(pictureId).lean())!;
  expect(picture).toMatchObject({ visibility: "public", status: "ready" });
  expect(picture.variants.length).toBeGreaterThan(0);
  for (const { key } of picture.variants) {
    const body = Buffer.from((await storage.read(key, "public"))!);
    for (const trace of ["Exif", "GPS", "TestPhone"]) expect(body.includes(trace), `${trace} in ${key}`).toBe(false);
  }
  expect(await storage.inspect(originalKey, "private")).toBeNull();
  return picture.key;
}
describe("services (SRV-02, SRV-07)", () => {
  const form = async (over: object = {}) =>
    serviceInput.parse({ ...(await getServiceRecord(owner, await serviceId("mandap")))!.form, ...over });

  it("start as a draft, and are public only when shown", async () => {
    const id = await saveService(owner, await form({ id: "", version: 0, nameEn: "Flower gate", nameBn: "ফুলের তোরণ", includedItems: [{ en: "Setup", bn: "" }] }));
    expect(await getPublicService(owner, "decoration", "flower-gate")).toBeNull();
    await setServiceStatus(owner, id, "active");
    expect(await getPublicService(owner, "decoration", "flower-gate")).toMatchObject({
      name: { bn: "ফুলের তোরণ" },
      includedItems: [{ en: "Setup", bn: "Setup" }],
      fromPrice: { status: "ON_REQUEST" },
    });
  });

  it("must belong to an own category, and the subcategory to that category", async () => {
    const other = await saveCategory(owner, category({ parentId: await treeId("Lighting"), nameEn: "LED" }));
    await expect(saveService(owner, await form({ subcategoryId: other }))).rejects.toMatchObject({ fieldErrors: { subcategoryId: "validation.chooseOne" } });
    await expect(saveService(owner, await form({ categoryId: new Types.ObjectId().toHexString() }))).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(saveService(owner, await form({ zoneIds: [new Types.ObjectId().toHexString()] }))).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("stay in the database when archived, with alternatives for drafts that hold them", async () => {
    const id = await serviceId("mandap");
    await setServiceStatus(owner, id, "archived");
    expect((await listPublicServices(owner)).map((s) => s.slug)).not.toContain("mandap");
    expect(await Service.exists({ _id: id })).not.toBeNull();
    const [gone, ...rest] = await listServiceReplacements(owner, [id, await serviceId("stage-decoration"), "nonsense"]);
    expect(rest).toEqual([]);
    expect(gone).toMatchObject({ id, name: { en: "Mandap" } });
    expect(gone!.alternatives.map((s) => s.slug)).toEqual(["stage-decoration", "entrance-decoration"]);
    expect((await listServices(owner, { q: "", status: "archived", categoryId: "" })).map((s) => s.name)).toEqual(["Mandap"]);
    await setServiceStatus(owner, id, "draft");
    expect((await getServiceRecord(owner, id))!.status).toBe("draft");
  });

  it("have pictures in the owner's order; a removed one is deleted from storage", async () => {
    const id = await serviceId("mandap");
    const uploads = [await upload("service"), await upload("service")];
    for (const u of uploads) await addServiceImage(owner, id, u.id);
    const pictures = (await Service.findById(id).lean())!.imageAssetIds;
    expect(pictures).toHaveLength(2);
    const [a, b] = [pictures[0]!, pictures[1]!];
    await expectClean(a, uploads[0]!.key);
    const key = await expectClean(b, uploads[1]!.key);
    await makeMainServiceImage(owner, id, b);
    expect((await getPublicService(owner, "decoration", "mandap"))!.imageUrl).toContain(key);
    await removeServiceImage(owner, id, b);
    expect(await storage.inspect(key, "public")).toBeNull();
    expect((await getServiceRecord(owner, id))!.images.map((i) => i.id)).toEqual([a.toHexString()]);
  });
});

describe("dishes (FOOD-01 to FOOD-04)", () => {
  const form = async (slug: string, over: object = {}) => dishInput.parse({ ...(await getDishRecord(owner, await dishId(slug)))!.form, ...over });

  it("start with 17 categories and the sample menu's dishes, none with a price", async () => {
    expect((await listDishCategories(owner)).map((c) => c.slug)).toEqual([...DISH_CATEGORY_KEYS]);
    const dishes = await MenuItem.find({}).lean();
    expect(dishes).toHaveLength(26);
    for (const d of dishes) {
      expect(d.nameBn, d.slug).toMatch(/[\u0980-\u09ff]/);
      expect([d.sellingPaise, d.internalCostPaise, d.premiumSurchargePaise, d.counterRule], d.slug).toEqual([null, null, null, null]);
    }
    const { items } = await listDishes(owner, { q: "kosha mangsho", view: "all", categoryId: "", page: 1 });
    expect(items.map((d) => d.nameBn)).toEqual(["মটন কষা"]);
    expect((await listDishes(owner, { q: "কষা মাংস", view: "all", categoryId: "", page: 1 })).total).toBe(1);
  });

  it("have a picture without the place it was taken; a new one replaces the old one", async () => {
    const id = await dishId("mutton-kosha");
    const pictureId = async () => (await MenuItem.findById(id).lean())!.imageAssetId!;
    const first = await upload("dish");
    await setDishImage(owner, id, first.id);
    const oldKey = await expectClean(await pictureId(), first.key);
    const second = await upload("dish");
    await setDishImage(owner, id, second.id);
    await expectClean(await pictureId(), second.key);
    expect(await storage.inspect(oldKey, "public")).toBeNull();
    await setDishImage(owner, id, null);
    expect((await getDishRecord(owner, id))!.imageUrl).toBeNull();
    expect(await MediaAsset.countDocuments({ purpose: "dish" })).toBe(0);
  });
  it("a premium dish without a surcharge is on request, 0 is included; a normal one keeps none", async () => {
    const id = await dishId("mutton-kosha");
    const surcharge = async () => (await getPricingConfig(owner)).dishes[id];
    await saveDish(owner, await form("mutton-kosha", { tier: "premium" }));
    expect(await surcharge()).toMatchObject({ premium: true, surchargePaise: null });
    await saveDish(owner, await form("mutton-kosha", { surcharge: "0" }));
    expect(await surcharge()).toMatchObject({ surchargePaise: 0 });
    await saveDish(owner, await form("mutton-kosha", { tier: "normal", surcharge: "60" }));
    expect((await MenuItem.findById(id).lean())!.premiumSurchargePaise).toBeNull();
  });

  it("only changes that matter for prices raise the pricing revision", async () => {
    await saveDish(owner, await form("salad", { descriptionEn: "Fresh" }));
    expect(await revision(owner)).toBe(0);
    await saveDish(owner, await form("salad", { countsTowardSlab: false }));
    expect(await revision(owner)).toBe(1);
  });

  it("quick add: a live counter does not count as an item", async () => {
    const counter = (await listDishCategories(owner)).find((c) => c.slug === "live-counter")!.id;
    const id = await quickAddDish(owner, { nameEn: "Jhalmuri", nameBn: "ঝালমুড়ি", categoryId: counter, diet: "veg" });
    expect((await getPricingConfig(owner)).dishes[id]).toMatchObject({ countsTowardSlab: false, counterRule: { type: "ON_REQUEST" } });
    await expect(archiveDishCategory(owner, counter)).rejects.toMatchObject({ messageKey: "pricing.errors.categoryInUse" });
  });

  it("bulk edit changes only what is different, and gives a surcharge only to premium dishes", async () => {
    const ids = [await dishId("doi-katla"), await dishId("mutton-kosha"), await dishId("salad")];
    const edit = (field: string, value: string, which = ids) => bulkEditDishes(owner, bulkDishInput.parse({ ids: which, field, value }));
    expect(await edit("tier", "premium", ids.slice(0, 2))).toBe(2);
    expect(await edit("tier", "premium")).toBe(1);
    expect(await edit("tier", "normal", ids.slice(2))).toBe(1);
    expect(await edit("surcharge", "40")).toBe(2);
    expect((await MenuItem.find({ premiumSurchargePaise: 4000 }).lean()).map((d) => d.slug).sort()).toEqual(["doi-katla", "mutton-kosha"]);
    expect(await edit("available", "no")).toBe(3);
    expect((await listDishOptions(owner)).filter((d) => !d.usable)).toHaveLength(3);
  });

  it("an archived dish leaves the price configuration and can come back", async () => {
    const id = await dishId("salad");
    await setDishArchived(owner, id, true);
    expect((await getPricingConfig(owner)).dishes[id]).toBeUndefined();
    await setDishArchived(owner, id, false);
    expect((await getPricingConfig(owner)).dishes[id]).toBeDefined();
  });

  describe("CSV (FOOD-03)", () => {
    const cells = (csv: string) => csv.slice(1).trim().split("\r\n").map((l) => l.split(","));

    it("an exported file imports back without a single change", async () => {
      await saveDish(owner, await form("mutton-kosha", { tier: "premium", surcharge: "60.50", cost: "90", descriptionEn: '=2+2, "hot"\nand spicy' }));
      const csv = await exportDishes(owner);
      expect(csv.startsWith("\uFEFF")).toBe(true);
      expect(csv).toContain("\"'=2+2");
      expect(await importDishes(owner, csv, true)).toEqual({ added: 0, changed: 0, unchanged: 26, problems: [], saved: false });
      expect(await lastAudit("dishes.exported")).toMatchObject({ category: "export" });
    });

    it("checks first, then adds and changes; prices stay exact and empty stays empty", async () => {
      const csv = cells(await exportDishes(owner));
      const at = (name: string) => csv[0]!.indexOf(name);
      const salad = csv.find((r) => r[0] === "salad")!;
      salad[at("tier")] = "premium";
      salad[at("premium_surcharge")] = "12.50";
      const fresh = salad.map((c, i) => (i === at("code") ? "" : i === at("name_en") ? "Green Salad" : i === at("premium_surcharge") ? "" : c));
      const text = [...csv, fresh].map((r) => r.join(",")).join("\n");
      expect(await importDishes(owner, text, false)).toMatchObject({ added: 1, changed: 1, unchanged: 25, saved: false });
      expect(await MenuItem.countDocuments({})).toBe(26);
      expect(await importDishes(owner, text, true)).toMatchObject({ added: 1, changed: 1, saved: true });
      expect(await MenuItem.findOne({ slug: "salad" }).lean()).toMatchObject({ premiumSurchargePaise: 1250, tier: "premium" });
      expect(await MenuItem.findOne({ slug: "green-salad" }).lean()).toMatchObject({ premiumSurchargePaise: null, createdBy: owner.userId });
      expect(await revision(owner)).toBe(1);
    });

    it("touches nothing when one line is wrong, and names the line", async () => {
      const csv = cells(await exportDishes(owner));
      const at = (name: string) => csv[0]!.indexOf(name);
      csv[1]![at("name_en")] = "Changed";
      csv[2]![at("selling_price")] = "about 50";
      csv[3]![at("category")] = "nowhere";
      csv[4]![0] = "not-there";
      const result = await importDishes(owner, csv.map((r) => r.join(",")).join("\r\n"), true);
      expect(result.saved).toBe(false);
      expect(result.problems.map((p) => p.line)).toEqual([3, 4, 5]);
      expect(await MenuItem.countDocuments({ nameEn: "Changed" })).toBe(0);
      expect((await importDishes(owner, "a,b\n1,2", true)).problems[0]!.text).toContain("code");
    });
  });
});

describe("menu templates (MENU-01 to MENU-04)", () => {
  const sample = async () => (await listMenuTemplates(owner, null))[0]!;

  it("start with the sample: 19 places, 18 counted items and a counter, everything on request", async () => {
    const row = await sample();
    expect(row).toMatchObject({ name: "Bengali Wedding Catering", places: 19, guests: 800, isSample: true, status: "active" });
    const { form, estimate } = (await getMenuTemplateRecord(owner, row.id))!;
    expect(form.nameBn).toMatch(/[\u0980-\u09ff]/);
    expect(form.sections.map((s) => s.slots.length)).toEqual([5, 14]);
    expect(estimate).toMatchObject({ status: "ON_REQUEST", totalPaise: null, issues: [], catering: { itemCount: 18, itemSlab: { min: 15, max: 18 } } });
  });

  it("can be copied as a draft and changed without touching the first", async () => {
    const id = await duplicateMenuTemplate(owner, (await sample()).id);
    const { form, status } = (await getMenuTemplateRecord(owner, id))!;
    expect(status).toBe("draft");
    form.sections[0]!.slots.pop();
    await saveMenuTemplate(owner, menuTemplateInput.parse({ ...form, nameEn: "Smaller menu", featured: true }));
    expect((await listMenuTemplates(owner, null)).map((m) => [m.name, m.places])).toEqual([
      ["Smaller menu", 18],
      ["Bengali Wedding Catering", 19],
    ]);
    expect(JSON.stringify((await lastAudit("menu.changed"))!.changes)).toContain("Coffee, Fuchka");
    await setMenuStatus(owner, id, "archived");
    expect(await listMenuTemplates(owner, null)).toHaveLength(1);
    expect(await listMenuTemplates(owner, "archived")).toHaveLength(1);
  });

  it("refuses places that make no sense, foreign dishes, and showing an empty menu", async () => {
    const { form } = (await getMenuTemplateRecord(owner, (await sample()).id))!;
    const [a, b] = [await dishId("salad"), await dishId("coffee")];
    const problems = (rule: string, options: [string, boolean][]) => {
      const slot = { key: "x", rule, noteEn: "", noteBn: "", options: options.map(([menuItemId, isDefault]) => ({ menuItemId, isDefault })) };
      const parsed = menuTemplateInput.safeParse({ ...form, sections: [{ key: "s", titleEn: "S", titleBn: "", slots: [slot] }] });
      return parsed.error?.issues.map((i) => i.message.replace("pricing.errors.", "")) ?? [];
    };
    expect(problems("single", [])).toEqual(["oneDish"]);
    expect(problems("single", [[a, true], [b, false]])).toEqual(["oneDish"]);
    expect(problems("choose_one", [[a, true]])).toEqual(["twoDishes"]);
    expect(problems("choose_one", [[a, true], [b, true]])).toEqual(["noChoice"]);
    expect(problems("alternatives", [[a, false], [b, false]])).toEqual(["noChoice"]);
    expect(problems("alternatives", [[a, true], [a, true]])).toEqual(["dishTwice"]);
    expect(problems("alternatives", [[a, true], [b, true]])).toEqual([]);

    const foreign = structuredClone(form);
    foreign.sections[0]!.slots[0]!.options[0]!.menuItemId = new Types.ObjectId().toHexString();
    await expect(saveMenuTemplate(owner, menuTemplateInput.parse(foreign))).rejects.toMatchObject({ code: "NOT_FOUND" });
    const empty = await saveMenuTemplate(owner, menuTemplateInput.parse({ ...form, id: "", version: 0, nameEn: "Empty", sections: [] }));
    await expect(setMenuStatus(owner, empty, "active")).rejects.toMatchObject({ code: "VALIDATION" });
    expect((await getMenuTemplateRecord(owner, empty))!.status, "the refusal changed nothing").toBe("draft");
  });

  it("the live counter is charged by its own rule on top of the plate rate (D-031)", async () => {
    const fuchka = (await getDishRecord(owner, await dishId("fuchka")))!.form;
    await saveDish(owner, dishInput.parse({ ...fuchka, counterRule: rule({ type: "FIXED", price: "9000" }) }));
    const result = price(await getPricingConfig(owner), {
      guests: 50,
      today: "2026-06-01",
      catering: { type: "FOOD_ONLY", guests: 50, menu: [{ key: "a", rule: "single", dishIds: [fuchka.id] }] },
    });
    expect(result.lines.find((l) => l.kind === "counter")).toMatchObject({ amountPaise: 900_000 });
  });
});

it("lets nobody but the owner change the catalogue (SEC-01)", async () => {
  const customer = await registerCustomer(owner);
  const id = await serviceId("mandap");
  const service = (await getServiceRecord(owner, id))!.form;
  for (const headers of [new Headers(), await headersFor(customer.email)]) {
    state.headers = headers;
    const results = await Promise.all([
      saveCategoryAction(category()),
      archiveCategoryAction(await treeId("Lighting")),
      saveServiceAction({ ...service, nameEn: "Stolen" }),
      setServiceStatusAction({ id, status: "archived" }),
    ]);
    expect(results.map((r) => r.ok)).toEqual([false, false, false, false]);
  }
  expect((await getServiceRecord(owner, id))!.form).toEqual(service);
});

describe("the change log speaks to the owner", () => {
  it("names the categories, dishes and areas of a change, and never writes an id as a value", async () => {
    const zone = await saveZone(owner, zoneInput.parse({ id: "", version: 0, nameEn: "Test area", nameBn: "", localities: [], pinCodes: "", transport: rule(), showPublicly: false, active: true }));
    const shown = async (action: string) => readableChanges((await lastAudit(action))!.changes);
    const event = (await EventType.findOne({ businessId: owner.businessId }).lean())!;
    const dishCategory = async (slug: string) => (await MenuCategory.findOne({ businessId: owner.businessId, slug }).lean())!;

    const service = (await getServiceRecord(owner, await serviceId("mandap")))!.form;
    await saveService(owner, serviceInput.parse({ ...service, zoneIds: [zone] }));
    expect(await shown("service.changed")).toEqual([{ field: "Areas", from: "empty", to: "Test area" }]);
    await saveService(owner, serviceInput.parse({ ...service, id: "", version: 0, nameEn: "Test gate" }));

    const salad = (await getDishRecord(owner, await dishId("salad")))!.form;
    const [rice, chutney] = [await dishCategory("rice"), await dishCategory("chutney")];
    await saveDish(owner, dishInput.parse({ ...salad, categoryId: String(rice._id), alternativeIds: [await dishId("papad")] }));
    expect(await shown("dish.changed")).toEqual([
      { field: "Alternatives", from: "empty", to: "Papad" },
      { field: "Category", from: "Salad", to: "Rice" },
    ]);
    await quickAddDish(owner, { nameEn: "Test dish", nameBn: "", categoryId: String(rice._id), diet: "veg" });
    await bulkEditDishes(owner, bulkDishInput.parse({ field: "categoryId", value: String(chutney._id), ids: [await dishId("salad")] }));
    expect(await shown("dishes.changed_together")).toEqual([{ field: "Salad: category", from: "Rice", to: "Chutney" }]);

    const moved = (await exportDishes(owner)).split("\r\n").map((l) => (l.startsWith("salad,") ? l.replace("chutney", "salad") : l));
    expect(await importDishes(owner, moved.join("\r\n"), true)).toMatchObject({ changed: 1, saved: true });
    expect(await shown("dishes.imported")).toEqual([{ field: "Salad: category", from: "Chutney", to: "Salad" }]);

    const offer = { id: "", version: 0, nameEn: "Test offer", nameBn: "", kind: "percent", percent: "10", amount: "", cap: "", minOrder: "" };
    await saveDiscount(owner, discountInput.parse({ ...offer, validFrom: "", validTo: "", eventTypeIds: [String(event._id)], active: true }));

    const values = (await AuditLog.find({ businessId: owner.businessId }).lean()).flatMap((l) => l.changes.map((c) => [c.from, c.to]));
    expect(values.length).toBeGreaterThan(20);
    expect(JSON.stringify(values)).not.toMatch(/"[0-9a-f]{24}"/);
  });
});
