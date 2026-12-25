import { Types } from "mongoose";
import { newRequestKey } from "@/core/money-form";
import { getCateringRatesForm } from "@/modules/catering/queries";
import { cateringRatesInput } from "@/modules/catering/schema";
import { saveCateringRates } from "@/modules/catering/service";
import { listPublicDishes } from "@/modules/food/queries";
import type { DraftSaveInput, DraftSection, PlanDraft } from "@/modules/menus/draft";
import { NEW_PACKAGE } from "@/modules/packages/admin-queries";
import { type PackageForm, packageInput } from "@/modules/packages/schema";
import { savePackage, setPackageStatus } from "@/modules/packages/service";
import type { TestOwner } from "./pricing";
import { withTestRates } from "./test-rates";

export async function setTestRates(owner: TestOwner): Promise<void> {
  await saveCateringRates(owner, cateringRatesInput.parse(withTestRates(await getCateringRatesForm(owner))));
}

/** Ordinary dishes that count for the plate rate, in the owner's order. */
export async function plainDishes(owner: TestOwner, count: number): Promise<string[]> {
  const { dishes } = await listPublicDishes(owner);
  const plain = dishes.filter((d) => !d.premium && !d.liveCounter && d.slug !== "mineral-water");
  if (plain.length < count) throw new Error(`only ${plain.length} ordinary dishes`);
  return plain.slice(0, count).map((d) => d.id);
}

export const formSections = (dishIds: string[]): PackageForm["sections"] => [
  {
    key: "main",
    titleEn: "Main",
    titleBn: "",
    slots: dishIds.map((menuItemId, i) => ({ key: `place-${i + 1}`, rule: "single", options: [{ menuItemId, isDefault: true }], noteEn: "", noteBn: "" })),
  },
];
export const draftMenu = (dishIds: string[]): DraftSection[] => [
  {
    key: "main",
    title: { en: "Main", bn: "" },
    slots: dishIds.map((menuItemId, i) => ({
      key: `place-${i + 1}`,
      rule: "single",
      options: [{ menuItemId, isDefault: true }],
      note: { en: "", bn: "" },
    })),
  },
];

/** A package on the website. */
export async function offerPackage(owner: TestOwner, over: Partial<PackageForm>): Promise<string> {
  const id = await savePackage(owner, packageInput.parse({ ...NEW_PACKAGE, nameEn: "Test package", ...over }));
  await setPackageStatus(owner, id, "active");
  return id;
}

export const newCustomer = (owner: TestOwner) => ({
  businessId: owner.businessId,
  userId: new Types.ObjectId(),
  customerId: new Types.ObjectId(),
});

export const saveInput = (draft: PlanDraft, over: Partial<DraftSaveInput> = {}): DraftSaveInput => ({
  id: "",
  draftKey: newRequestKey(),
  editorId: newRequestKey(),
  clientRev: 1,
  version: 0,
  draft,
  shown: null,
  ...over,
});
