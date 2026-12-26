import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import { newRequestKey } from "@/core/money-form";
import { isAppError } from "@/core/errors";
import { getCateringRatesForm } from "@/modules/catering/queries";
import { cateringRatesInput } from "@/modules/catering/schema";
import { saveCateringRates } from "@/modules/catering/service";
import { type DraftSaveInput, emptyDraft, type PlanDraft } from "@/modules/menus/draft";
import { addDish } from "@/modules/menus/edit";
import { SavedMenu } from "@/modules/menus/model";
import { getSavedMenu, listPublicMenus, listSavedMenus } from "@/modules/menus/queries";
import { deleteOwnMenu, duplicateOwnMenu, renameOwnMenu, saveOwnMenu } from "@/modules/menus/service";
import { listGoneDishes, listPublicDishes } from "@/modules/food/queries";
import { MenuItem } from "@/modules/food/model";
import { fillCells, setupCatalogue, type TestOwner } from "../setup/pricing";

vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let owner: TestOwner;
let me: TestOwner & { customerId: Types.ObjectId };
let other: typeof me;

async function setRate(price: string) {
  const form = await getCateringRatesForm(owner);
  await saveCateringRates(owner, cateringRatesInput.parse(fillCells(form, "COMPLETE", price)));
}

beforeAll(async () => {
  owner = await setupCatalogue();
  await SavedMenu.init();
  const customer = () => ({ businessId: owner.businessId, userId: new Types.ObjectId(), customerId: new Types.ObjectId() });
  [me, other] = [customer(), customer()];
  await setRate("500");
});
beforeEach(async () => {
  await SavedMenu.collection.deleteMany({});
});

async function threeDishes(over: Partial<PlanDraft> = {}): Promise<PlanDraft> {
  const { dishes, categories } = await listPublicDishes(owner);
  const places = { categories, categoryOf: (id: string) => dishes.find((d) => d.id === id)?.categoryId };
  const plain = dishes.filter((d) => !d.premium && !d.liveCounter).slice(0, 3);
  return emptyDraft({ name: "Wedding", guests: 100, sections: plain.reduce((m, d) => addDish(m, d.id, places), emptyDraft().sections), ...over });
}
const input = (draft: PlanDraft, over: Partial<DraftSaveInput> = {}): DraftSaveInput => ({
  id: "",
  draftKey: newRequestKey(),
  editorId: newRequestKey(),
  clientRev: 1,
  version: 0,
  draft,
  shown: null,
  ...over,
});
const code = (work: Promise<unknown>) => work.then(() => "ok", (e) => (isAppError(e) ? e.code : String(e)));

describe("saving a menu (MB-06)", () => {
  it("saves, reopens with the same content and the same price", async () => {
    const draft = await threeDishes();
    const saved = await saveOwnMenu(me, input(draft, { shown: { status: "PRICED", totalPaise: 5_000_000 } }));
    expect(saved).toMatchObject({ clientRev: 1, version: 0, priceChanged: false, config: null, price: { status: "PRICED", totalPaise: 5_000_000 } });
    const again = await getSavedMenu(me, saved.id);
    expect(again?.draft).toEqual(draft);
    expect(again?.price?.totalPaise).toBe(5_000_000);
    expect(await listSavedMenus(me)).toMatchObject([{ id: saved.id, name: "Wedding", dishes: 3, guests: 100 }]);
  });

  it("takes its own price, not the one from the browser, and says so (PRC-02)", async () => {
    const saved = await saveOwnMenu(me, input(await threeDishes(), { shown: { status: "PRICED", totalPaise: 1 } }));
    expect(saved.priceChanged).toBe(true);
    expect(saved.price?.totalPaise).toBe(5_000_000);
    expect(saved.config?.version).toBe(saved.price?.configVersion);
  });

  it("remembers no price for a menu that is not complete", async () => {
    const saved = await saveOwnMenu(me, input(await threeDishes({ guests: 0 })));
    expect(saved.price).toBeNull();
  });

  it("adds no second record when the first save is repeated", async () => {
    const first = input(await threeDishes());
    const a = await saveOwnMenu(me, first);
    const b = await saveOwnMenu(me, { ...first, clientRev: 2 });
    expect(b.id).toBe(a.id);
    const both = input(await threeDishes());
    const [c, d] = await Promise.all([saveOwnMenu(me, both), saveOwnMenu(me, both)]);
    expect(c.id).toBe(d.id);
    expect(await SavedMenu.countDocuments({ businessId: owner.businessId })).toBe(2);
  });

  it("goes on after a lost answer, and refuses to overwrite another device", async () => {
    const draft = await threeDishes();
    const first = input(draft);
    const { id } = await saveOwnMenu(me, first);
    const mine = { ...first, id, clientRev: 2 };
    await saveOwnMenu(me, mine); // the browser never hears of version 1
    expect((await saveOwnMenu(me, { ...mine, clientRev: 3 })).version).toBe(2);
    const elsewhere = input(draft, { id, version: 0, clientRev: 9 });
    expect(await code(saveOwnMenu(me, elsewhere))).toBe("CONFLICT");
    expect((await saveOwnMenu(me, { ...elsewhere, version: 2 })).version).toBe(3);
    expect(await code(saveOwnMenu(me, { ...mine, clientRev: 4, version: 2 }))).toBe("CONFLICT");
  });

  it("refuses dishes that are not in this business", async () => {
    const draft = await threeDishes();
    draft.sections[0]!.slots[0]!.options[0]!.menuItemId = new Types.ObjectId().toHexString();
    expect(await code(saveOwnMenu(me, input(draft)))).toBe("VALIDATION");
  });

  it("limits how many menus one person keeps", async () => {
    const draft = await threeDishes();
    const { id } = await saveOwnMenu(me, input(draft));
    const row = (await SavedMenu.findById(id).lean())!;
    await SavedMenu.collection.insertMany(Array.from({ length: 49 }, () => ({ ...row, _id: new Types.ObjectId(), draftKey: newRequestKey() })) as never[]);
    expect(await code(saveOwnMenu(me, input(draft)))).toBe("QUOTA_EXCEEDED");
    expect(await code(saveOwnMenu(me, input(draft, { id })))).toBe("ok");
  });
});

describe("a menu belongs to one customer (SEC-02)", () => {
  it("does not exist for anyone else: not to read, save, rename, copy or delete", async () => {
    const draft = await threeDishes();
    const { id } = await saveOwnMenu(me, input(draft));
    expect(await getSavedMenu(other, id)).toBeNull();
    expect(await listSavedMenus(other)).toEqual([]);
    const tries: (() => Promise<unknown>)[] = [
      () => saveOwnMenu(other, input({ ...draft, name: "Taken" }, { id })),
      () => renameOwnMenu(other, id, "Taken"),
      () => duplicateOwnMenu(other, id),
      () => deleteOwnMenu(other, id),
    ];
    for (const attempt of tries) expect(await code(attempt())).toBe("NOT_FOUND");
    expect((await getSavedMenu(me, id))?.draft.name).toBe("Wedding");
  });

  it("the same first-save key of two people makes two menus", async () => {
    const first = input(await threeDishes());
    expect((await saveOwnMenu(me, first)).id).not.toBe((await saveOwnMenu(other, first)).id);
  });
});

describe("the list of menus", () => {
  it("renames, copies and deletes; a deleted menu cannot be opened or saved again", async () => {
    const first = input(await threeDishes());
    const { id } = await saveOwnMenu(me, first);
    await renameOwnMenu(me, id, "  Reception <b>night</b> ");
    const copy = await duplicateOwnMenu(me, id);
    expect((await listSavedMenus(me)).map((m) => m.name).sort()).toEqual(["Reception night", "Reception night (2)"]);
    expect((await getSavedMenu(me, copy))!.draft.sections).toEqual((await getSavedMenu(me, id))!.draft.sections);
    // The page that still has it open is told, instead of bringing the old name back.
    expect(await code(saveOwnMenu(me, { ...first, id, clientRev: 2 }))).toBe("CONFLICT");
    await deleteOwnMenu(me, id);
    expect(await getSavedMenu(me, id)).toBeNull();
    expect(await code(saveOwnMenu(me, { ...first, id, version: 2 }))).toBe("NOT_FOUND");
    expect(await SavedMenu.countDocuments({ _id: id })).toBe(1);
  });
});

describe("what the builder starts from", () => {
  it("lists active templates with their dishes and no price", async () => {
    const [sample] = await listPublicMenus(owner);
    expect(sample).toMatchObject({ slug: "bengali-wedding-catering", suggestedGuests: 800, isSample: true });
    expect(sample!.sections.flatMap((s) => s.slots)).toHaveLength(19);
    expect(JSON.stringify(sample)).not.toContain("Paise");
  });

  it("names dishes that are no longer offered, with what can replace them", async () => {
    const { dishes } = await listPublicDishes(owner);
    const papad = dishes.find((d) => d.slug === "papad")!;
    await MenuItem.updateOne({ _id: papad.id }, { $set: { available: false } });
    expect((await listPublicDishes(owner)).dishes.map((d) => d.slug)).not.toContain("papad");
    expect(await listGoneDishes(owner, [papad.id, dishes[0]!.id, "nonsense"])).toMatchObject([{ id: papad.id, name: { en: "Papad" } }]);
    await MenuItem.updateOne({ _id: papad.id }, { $set: { available: true } });
  });
});
