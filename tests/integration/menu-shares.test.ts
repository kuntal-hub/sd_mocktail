import { beforeAll, describe, expect, it, vi } from "vitest";
import { emptyDraft } from "@/modules/menus/draft";
import { getMenuForCard, getSharedMenu } from "@/modules/menus/queries";
import { deleteOwnMenu, forgetMenus, saveOwnMenu, shareOwnMenu } from "@/modules/menus/service";
import { findShare, listShareLinks } from "@/modules/shares/queries";
import { draftMenu, newCustomer, plainDishes, saveInput, setTestRates } from "../setup/packages";
import { setupCatalogue, type TestOwner } from "../setup/pricing";

/** MB-07, SEC-02: only the owner of a menu can share it, and a link shows dishes and nothing else. */
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let owner: TestOwner;
let dishes: string[];
beforeAll(async () => {
  owner = await setupCatalogue();
  await setTestRates(owner);
  dishes = await plainDishes(owner, 3);
});

const saved = async (customer: ReturnType<typeof newCustomer>) =>
  (await saveOwnMenu(customer, saveInput(emptyDraft({ name: "Boubhat", guests: 120, sections: draftMenu(dishes) })))).id;

describe("sharing a saved menu", () => {
  it("leads to the dishes, without a price, a person or an id", async () => {
    const me = newCustomer(owner);
    const token = await shareOwnMenu(me, await saved(me), 7);
    const share = await findShare(owner, token);
    expect(share?.kind).toBe("menu");
    const view = (await getSharedMenu(owner, share!.resourceId))!;
    expect(Object.keys(view).sort()).toEqual(["guests", "name", "sections"]);
    expect(view.sections[0]!.places).toHaveLength(3);
    const text = JSON.stringify(view);
    expect(text).not.toMatch(/paise|price|cost|customer|[a-f0-9]{24}/i);
  });

  it("fills a menu card only from one's own menu", async () => {
    const me = newCustomer(owner);
    const id = await saved(me);
    expect((await getMenuForCard(me, id))?.courses[0]?.dishes).toHaveLength(3);
    expect(await getMenuForCard(newCustomer(owner), id)).toBeNull();
    expect(await getMenuForCard(me, "nonsense")).toBeNull();
  });

  it("is refused for another customer's menu", async () => {
    const id = await saved(newCustomer(owner));
    await expect(shareOwnMenu(newCustomer(owner), id, 7)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("stops when the menu is deleted, and when the customer's details are removed", async () => {
    const me = newCustomer(owner);
    const [first, second] = [await saved(me), await saved(me)];
    const tokens = [await shareOwnMenu(me, first, 30), await shareOwnMenu(me, second, 30)];
    await deleteOwnMenu(me, first);
    expect(await findShare(owner, tokens[0])).toBeNull();
    const still = await findShare(owner, tokens[1]);
    expect(still).not.toBeNull();
    await forgetMenus(owner, me.customerId);
    expect(await findShare(owner, tokens[1])).toBeNull();
    expect(await getSharedMenu(owner, still!.resourceId)).toBeNull();
    expect(await listShareLinks(owner, "menu", still!.resourceId)).toEqual([]);
  });
});
