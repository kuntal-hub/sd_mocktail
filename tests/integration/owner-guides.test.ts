import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSetupSteps } from "@/modules/business/setup";
import { servicePriceInput } from "@/modules/catalog/schema";
import { saveServicePrice } from "@/modules/catalog/service";
import { getCateringRatesForm } from "@/modules/catering/queries";
import { cateringRatesInput } from "@/modules/catering/schema";
import { saveCateringRates } from "@/modules/catering/service";
import { getDishRecord, listDishCategories } from "@/modules/food/admin-queries";
import { dishInput } from "@/modules/food/schema";
import { quickAddDish, saveDish, setDishArchived } from "@/modules/food/service";
import { listTranslationGaps } from "@/modules/translations/queries";
import { fillCells, rule, serviceId, servicePrice, setupCatalogue, type TestOwner } from "../setup/pricing";

vi.mock("next/cache", () => ({ refresh: () => undefined, updateTag: () => undefined }));

let owner: TestOwner;
beforeEach(async () => {
  owner = await setupCatalogue();
});

describe("missing Bengali (ADM-07.T)", () => {
  const gapsOf = async (title: string) => (await listTranslationGaps(owner)).find((g) => g.title === title)!.gaps;

  it("the starting data is complete", async () => {
    const open = (await listTranslationGaps(owner)).filter((g) => g.gaps.length > 0 && g.title !== "Business Profile");
    expect(open).toEqual([]);
  });

  it("names the texts to add and where, until they are there or the dish is archived", async () => {
    const [category] = await listDishCategories(owner);
    const id = await quickAddDish(owner, { nameEn: "Test Dish", nameBn: "", categoryId: category!.id, diet: "veg" });
    expect(await gapsOf("Dishes")).toEqual([{ id, name: "Test Dish", missing: ["Name"], href: `/admin/catering/dishes/${id}` }]);
    const { form } = (await getDishRecord(owner, id))!;
    await saveDish(owner, dishInput.parse({ ...form, nameBn: "পরীক্ষা", descriptionEn: "Fresh" }));
    expect(await gapsOf("Dishes")).toMatchObject([{ missing: ["Description"] }]);
    await setDishArchived(owner, id, true);
    expect(await gapsOf("Dishes")).toEqual([]);
  });

  it("lists the named prices of a service under that service", async () => {
    const mandap = await serviceId("mandap");
    const id = await saveServicePrice(
      owner,
      servicePriceInput.parse(servicePrice(mandap, { kind: "other", nameEn: "Small", rule: rule({ type: "FIXED", price: "10" }) })),
    );
    expect(await gapsOf("Service prices")).toMatchObject([{ id, missing: ["Name"], href: `/admin/services/${mandap}/prices/${id}` }]);
  });
});

it("the setup guide ticks rates, prices and dishes only from the owner's own data (ADM-06)", async () => {
  const done = async () =>
    (await getSetupSteps(owner)).filter((s) => ["rates", "service-prices", "dishes"].includes(s.key) && s.done).map((s) => s.key);
  expect(await done(), "the starting data has no prices and no own dish").toEqual([]);

  // A cost alone is not a rate that customers can see.
  await saveCateringRates(owner, cateringRatesInput.parse(fillCells(await getCateringRatesForm(owner), "FOOD_ONLY", "", "200")));
  expect(await done()).toEqual([]);
  await saveCateringRates(owner, cateringRatesInput.parse(fillCells(await getCateringRatesForm(owner), "FOOD_ONLY", "300")));
  await saveServicePrice(
    owner,
    servicePriceInput.parse(servicePrice(await serviceId("mandap"), { rule: rule({ type: "FIXED", price: "10" }) })),
  );
  const [category] = await listDishCategories(owner);
  await quickAddDish(owner, { nameEn: "Test Dish", nameBn: "", categoryId: category!.id, diet: "veg" });
  expect(await done()).toEqual(["rates", "service-prices", "dishes"]);
});
