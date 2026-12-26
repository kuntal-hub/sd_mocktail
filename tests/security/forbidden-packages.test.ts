import { beforeAll, describe, expect, it, vi } from "vitest";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { getCateringRatesForm } from "@/modules/catering/queries";
import { cateringRatesInput } from "@/modules/catering/schema";
import { saveCateringRates } from "@/modules/catering/service";
import { EventPlan } from "@/modules/events/model";
import { getCateringDraft, getPackageDraft, listPlanDrafts } from "@/modules/events/queries";
import { saveCateringDraft, savePackageDraft } from "@/modules/events/service";
import { builderSetup } from "@/modules/menus/builder-setup";
import { SavedMenu } from "@/modules/menus/model";
import { getSavedMenu, listMenusToStartFrom, listPublicMenus, listSavedMenus } from "@/modules/menus/queries";
import { saveOwnMenu } from "@/modules/menus/service";
import { getPackageRecord, listPackages } from "@/modules/packages/admin-queries";
import { draftFromBase } from "@/modules/packages/base";
import { getPackageToCustomise, getPublicPackage, listPublicPackages } from "@/modules/packages/queries";
import { forbiddenIn } from "../setup/forbidden";
import { formSections, newCustomer, offerPackage, plainDishes, saveInput } from "../setup/packages";
import { fillCells, rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

vi.mock("next/server", () => ({ connection: async () => {} }));

/** SEC-03 for Phase 5: builders, saved menus, plans and package pages never receive a cost or the below-cost warning. */
const planted = ["700101", "700606", "700707"];
let owner: TestOwner;
let me: ReturnType<typeof newCustomer>;
const slug = "test-package";

beforeAll(async () => {
  owner = await setupCatalogue();
  await Promise.all([EventPlan.collection.deleteMany({}), SavedMenu.collection.deleteMany({})]);
  me = newCustomer(owner);
  await saveCateringRates(owner, cateringRatesInput.parse(fillCells(await getCateringRatesForm(owner), "COMPLETE", "500", "7001.01")));
  const mandap = await serviceId("mandap");
  await saveServicePrice(
    owner,
    servicePriceInput.parse(servicePrice(mandap, { rule: rule({ type: "FIXED", price: "20000", cost: "7006.06" }), vendorRate: "7007.07" })),
  );
  await offerPackage(owner, {
    basePrice: "100",
    specialPerPlate: "450",
    sections: formSections(await plainDishes(owner, 8)),
    services: [{ serviceId: mandap, ruleId: "", qty: "", required: true }],
    addOnIds: [mandap],
  });
});

const check = (value: unknown) => expect(forbiddenIn(JSON.parse(JSON.stringify(value)), { planted })).toEqual([]);

describe("costs of packages stay with the owner", () => {
  it("the owner's own view has them, so this test would notice them", async () => {
    const [row] = await listPackages(owner, "active");
    expect(row?.belowCost).toBe(true);
    const record = await getPackageRecord(owner, row!.id);
    expect(forbiddenIn(JSON.parse(JSON.stringify(record)))).toContain("check.costPaise");
  });

  it("public pages and the builders' data", async () => {
    check(await listPublicPackages(owner));
    check(await getPublicPackage(owner, slug));
    check(await getPackageToCustomise(owner, slug));
    check(await listPublicMenus(owner));
    check(await builderSetup(owner, null));
  });

  it("what a customer saves and gets back", async () => {
    const { copy } = (await getPackageToCustomise(owner, slug))!;
    const draft = draftFromBase(copy.base, "Ours");
    // An impossible shown price makes the server send its prices along.
    const shown = { status: "PRICED", totalPaise: 1 } as const;
    const pkg = await savePackageDraft(me, copy.id, saveInput(draft, { shown }));
    const catering = await saveCateringDraft(me, saveInput(draft, { shown }));
    const menu = await saveOwnMenu(me, saveInput(draft, { shown }));
    expect(pkg.config).not.toBeNull();
    check([pkg, catering, menu]);
    check(await getPackageDraft(me, pkg.id));
    check(await getCateringDraft(me, catering.id));
    check(await getSavedMenu(me, menu.id));
    check([await listPlanDrafts(me), await listSavedMenus(me), await listMenusToStartFrom(me)]);
  });
});
