import type { Discount, PackageForPricing } from "@/core/pricing";
import { type DraftSection, draftCatering, emptyDraft, type PackageToPrice, type PlanDraft } from "@/modules/menus/draft";
import { menuDishIds, withoutDishes } from "@/modules/menus/edit";
import type { PackagePart } from "./constants";

/**
 * A package as the customiser works with it, and the rules about what may change (PKG-04 to PKG-06).
 * Pure and safe for browsers: the browser uses it to lock parts, the server to refuse them.
 */
export interface PackageBase {
  cateringType: PlanDraft["cateringType"];
  guests: number;
  sections: DraftSection[];
  components: PlanDraft["components"];
  services: (PlanDraft["services"][number] & { required: boolean })[];
}
export type PackageRules = Record<PackagePart, boolean>;

/** Everything a customer's copy keeps of the package. */
export interface PackageCopy {
  id: string;
  basePricePaise: number | null;
  perPlateOffsetPaise: number;
  minGuests: number | null;
  maxGuests: number | null;
  base: PackageBase;
  rules: PackageRules;
  /** The package's own offers that are still running */
  discounts: Discount[];
}

/** The package before anybody changes it. */
export const draftFromBase = (base: PackageBase, name = ""): PlanDraft =>
  emptyDraft({
    name,
    cateringType: base.cateringType,
    guests: base.guests,
    sections: base.sections,
    components: base.components,
    services: base.services.map(({ serviceId, ruleId, qty }) => ({ serviceId, ruleId, qty })),
  });

export function packageToPrice(copy: PackageCopy): PackageToPrice {
  const { base, id, basePricePaise, perPlateOffsetPaise, discounts, minGuests, maxGuests } = copy;
  const services: PackageForPricing["base"]["services"] = base.services.map((s) => ({
    serviceId: s.serviceId,
    ruleId: s.ruleId || undefined,
    qty: s.qty ?? undefined,
    required: s.required,
  }));
  return { id, basePricePaise, perPlateOffsetPaise, discounts, minGuests, maxGuests, base: { catering: draftCatering(base), services } };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** With `choices`, a different pick in a "choose one" place counts too. */
const menuText = (sections: readonly DraftSection[], choices: boolean) =>
  sections.map((s) => [
    s.key,
    s.slots.map((slot) => [
      slot.key,
      slot.rule,
      slot.options.map((o) => [o.menuItemId, slot.rule === "choose_one" && !choices ? null : o.isDefault]),
    ]),
  ]);
/** The same menu, apart from picks in places where the owner offers a choice: those are always free. */
const onlyChoicesDiffer = (a: readonly DraftSection[], b: readonly DraftSection[]) => same(menuText(a, false), menuText(b, false));

const servicesText = (services: PlanDraft["services"]) =>
  services.map((s) => `${s.serviceId} ${s.ruleId} ${s.qty ?? ""}`).sort();
const componentsText = (components: PlanDraft["components"]) => components.map((c) => `${c.key} ${c.qty ?? ""}`).sort();
const sameExtras = (draft: PlanDraft, base: PackageBase) =>
  same(servicesText(draft.services), servicesText(base.services)) && same(componentsText(draft.components), componentsText(base.components));

const hasRequired = (draft: PlanDraft, base: PackageBase) =>
  base.services.every((s) => !s.required || draft.services.some((x) => x.serviceId === s.serviceId));

/** The first part that was changed although the package does not allow it; null when all is well. */
export function lockedPart(draft: PlanDraft, copy: PackageCopy, isPremium: (dishId: string) => boolean): PackagePart | null {
  const { base, rules } = copy;
  if (!rules.menu && !onlyChoicesDiffer(draft.sections, base.sections)) return "menu";
  if (!rules.premium && addedPremium(draft, base, isPremium).size > 0) return "premium";
  if (!rules.cateringType && draft.cateringType !== base.cateringType) return "cateringType";
  if (!rules.guests && draft.guests !== base.guests) return "guests";
  if (!hasRequired(draft, base) || (!rules.services && !sameExtras(draft, base))) return "services";
  if (!rules.decorationTheme && draft.themeId !== "") return "decorationTheme";
  return null;
}

function addedPremium(draft: PlanDraft, base: PackageBase, isPremium: (dishId: string) => boolean): Set<string> {
  const given = new Set(menuDishIds(base.sections));
  return new Set(menuDishIds(draft.sections).filter((id) => !given.has(id) && isPremium(id)));
}

/**
 * Brings a draft in line with a package. Parts the customer never touched (they still equal `old`)
 * take the package's present content, their own changes stay as long as the rules allow them, and
 * required services are always there. With `old` = the package itself it only repairs what is locked.
 */
export function fitDraft(draft: PlanDraft, copy: PackageCopy, old: PackageBase, isPremium: (dishId: string) => boolean): PlanDraft {
  const { base, rules } = copy;
  const untouchedMenu = same(menuText(draft.sections, true), menuText(old.sections, true));
  let sections = draft.sections;
  if (untouchedMenu || (!rules.menu && !onlyChoicesDiffer(draft.sections, base.sections))) sections = base.sections;
  else if (!rules.premium) sections = withoutDishes(sections, addedPremium(draft, base, isPremium));

  const services: PlanDraft["services"] = [];
  const plain = ({ serviceId, ruleId, qty }: PlanDraft["services"][number]) => ({ serviceId, ruleId, qty });
  if (!rules.services) services.push(...base.services.map(plain));
  else {
    for (const mine of draft.services) {
      const before = old.services.find((s) => s.serviceId === mine.serviceId);
      const now = base.services.find((s) => s.serviceId === mine.serviceId);
      const untouched = before !== undefined && same(plain(before), plain(mine));
      if (untouched && now) services.push(plain(now));
      else if (!untouched) services.push(mine);
    }
    for (const s of base.services) {
      const isNew = !old.services.some((x) => x.serviceId === s.serviceId);
      if ((isNew || s.required) && !services.some((x) => x.serviceId === s.serviceId)) services.push(plain(s));
    }
  }
  const untouchedExtras = same(componentsText(draft.components), componentsText(old.components));
  return {
    ...draft,
    sections,
    services,
    components: untouchedExtras || !rules.services ? base.components : draft.components,
    cateringType: draft.cateringType === old.cateringType || !rules.cateringType ? base.cateringType : draft.cateringType,
    guests: draft.guests === old.guests || !rules.guests ? base.guests : draft.guests,
    themeId: rules.decorationTheme ? draft.themeId : "",
  };
}
