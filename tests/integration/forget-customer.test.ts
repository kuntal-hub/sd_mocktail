import mongoose from "mongoose";
import { beforeAll, expect, it, vi } from "vitest";
import { Customer } from "@/modules/customers/model";
import { deletePlanDraft, saveCateringDraft, savePackageDraft } from "@/modules/events/service";
import { emptyDraft } from "@/modules/menus/draft";
import { deleteOwnMenu, saveOwnMenu, shareOwnMenu } from "@/modules/menus/service";
import { draftFromBase } from "@/modules/packages/base";
import { Package } from "@/modules/packages/model";
import { getPackageToCustomise } from "@/modules/packages/queries";
import { deleteCustomerAccount } from "@/modules/users/service";
import { registerCustomer } from "../setup/auth";
import { draftMenu, formSections, offerPackage, plainDishes, saveInput, setTestRates } from "../setup/packages";
import { setupCatalogue, type TestOwner } from "../setup/pricing";

/** SEC-12: menus, plans and their links go with the customer; only the empty record and the log stay. */
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);

let owner: TestOwner;
let dishes: string[];
let packageId: string;
beforeAll(async () => {
  owner = await setupCatalogue();
  await setTestRates(owner);
  dishes = await plainDishes(owner, 4);
  packageId = await offerPackage(owner, { guests: "300", basePrice: "135000", sections: formSections(dishes.slice(0, 3)) });
});

async function customerWithPlans() {
  const { userId, email } = await registerCustomer(owner);
  const row = (await Customer.findOne({ userId }).lean())!;
  const me = { businessId: owner.businessId, userId, customerId: row._id };
  const menu = () => saveOwnMenu(me, saveInput(emptyDraft({ name: "Private wedding menu", guests: 120, sections: draftMenu(dishes) })));
  await shareOwnMenu(me, (await menu()).id, 30);
  await deleteOwnMenu(me, (await menu()).id);
  const plan = emptyDraft({ name: "Private wedding plan", guests: 80, sections: draftMenu(dishes), notes: "Private wish" });
  await saveCateringDraft(me, saveInput(plan));
  await deletePlanDraft(me, (await saveCateringDraft(me, saveInput(plan))).id);
  const { slug } = (await Package.findById(packageId).lean())!;
  const own = draftFromBase((await getPackageToCustomise(owner, slug))!.copy.base, "Private wedding package");
  await savePackageDraft(me, packageId, saveInput(own));
  return { ...me, email };
}

/** Every collection that still mentions one of these texts, with the number of documents. */
async function mentions(texts: string[]): Promise<Record<string, number>> {
  const db = mongoose.connection.db!;
  const found: Record<string, number> = {};
  for (const { name } of await db.listCollections().toArray()) {
    const rows = await db.collection(name).find().toArray();
    const count = rows.filter((row) => texts.some((x) => JSON.stringify(row).includes(x))).length;
    if (count > 0) found[name] = count;
  }
  return found;
}

it("leaves nothing of a customer's menus, plans and links, and nothing of another customer is touched", async () => {
  const [gone, stays] = [await customerWithPlans(), await customerWithPlans()];
  const words = ["Private w"];
  const before = await mentions([gone.customerId.toHexString()]);
  expect(before).toMatchObject({ [collection("SavedMenu")]: 2, [collection("EventPlan")]: 3 });

  await deleteCustomerAccount(owner, gone.customerId);
  const after = await mentions([gone.customerId.toHexString(), gone.userId.toHexString(), gone.email]);
  expect(Object.keys(after).filter((name) => ![collection("Customer"), collection("AuditLog")].includes(name))).toEqual([]);
  expect(await mentions([stays.customerId.toHexString()])).toMatchObject({ [collection("SavedMenu")]: 2, [collection("EventPlan")]: 3 });
  expect(await mentions(words)).toEqual({ [collection("SavedMenu")]: 2, [collection("EventPlan")]: 3 });
});

const collection = (model: string) => mongoose.model(model).collection.collectionName;
