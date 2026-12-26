import type { DraftSection, DraftSlot } from "./draft";

/**
 * Changes to a menu (MB-03). Pure: every function returns new sections and leaves the old ones alone,
 * so undo can simply put the old ones back. Used by the menu builder, the catering booking, the
 * package customiser and, from Phase 6, the event wizard.
 */

type Sections = readonly DraftSection[];

export interface DishCategoryInfo {
  id: string;
  slug: string;
  name: { en: string; bn: string };
}
/** The categories in the owner's order, and which one a dish is in. */
export interface DishPlaces {
  categories: readonly DishCategoryInfo[];
  categoryOf: (dishId: string) => string | undefined;
}

const all = (sections: Sections): DraftSlot[] => sections.flatMap((s) => s.slots);

/** Every dish the menu mentions, also the ones that are only offered as a choice. */
export const menuDishIds = (sections: Sections): string[] => [
  ...new Set(all(sections).flatMap((slot) => slot.options.map((o) => o.menuItemId))),
];

export const countPlaces = (sections: Sections): number => all(sections).length;

export const findSlot = (sections: Sections, slotKey: string): DraftSlot | undefined => all(sections).find((s) => s.key === slotKey);

function freshKey(sections: Sections): string {
  const used = new Set(all(sections).map((s) => s.key));
  let n = used.size + 1;
  while (used.has(`dish-${n}`)) n += 1;
  return `dish-${n}`;
}

const mapSlots = (sections: Sections, change: (slot: DraftSlot) => DraftSlot | null): DraftSection[] =>
  withoutEmpty(sections.map((s) => ({ ...s, slots: s.slots.flatMap((slot) => change(slot) ?? []) })));

const withoutEmpty = (sections: DraftSection[]) => sections.filter((s) => s.slots.length > 0);

/**
 * Adds a dish where a reader of the menu expects it: beside dishes of its category. A menu started
 * from a template keeps its own sections, and the dish joins the one with the nearest category.
 */
export function addDish(sections: Sections, dishId: string, places: DishPlaces): DraftSection[] {
  if (menuDishIds(sections).includes(dishId)) return [...sections];
  const slot: DraftSlot = {
    key: freshKey(sections),
    rule: "single",
    options: [{ menuItemId: dishId, isDefault: true }],
    note: { en: "", bn: "" },
  };
  const put = (key: string) => sections.map((s) => (s.key === key ? { ...s, slots: [...s.slots, slot] } : s));
  const order = (dish: string) => places.categories.findIndex((c) => c.id === places.categoryOf(dish));
  const ordersOf = (s: DraftSection) => menuDishIds([s]).map(order).filter((n) => n >= 0);
  const mine = order(dishId);

  const same = sections.find((s) => ordersOf(s).includes(mine));
  if (same && mine >= 0) return put(same.key);

  const own = sections.filter((s) => !places.categories.some((c) => c.slug === s.key));
  if (own.length > 0) {
    const distance = (s: DraftSection) => Math.min(...ordersOf(s).map((n) => Math.abs(n - mine)), places.categories.length + 1);
    return put(own.reduce((best, s) => (distance(s) < distance(best) ? s : best)).key);
  }

  const category = places.categories[mine];
  const section: DraftSection = category
    ? { key: category.slug, title: { ...category.name }, slots: [slot] }
    : { key: "more", title: { en: "More dishes", bn: "আরও পদ" }, slots: [slot] };
  if (sections.some((s) => s.key === section.key)) return put(section.key);
  const later = sections.findIndex((s) => places.categories.findIndex((c) => c.slug === s.key) > mine);
  return later < 0 || mine < 0 ? [...sections, section] : [...sections.slice(0, later), section, ...sections.slice(later)];
}

export const removeSlot = (sections: Sections, slotKey: string): DraftSection[] =>
  mapSlots(sections, (slot) => (slot.key === slotKey ? null : slot));

/** Keeps the slot valid: one dish left is an ordinary place, and something is always chosen. */
function tidy(slot: DraftSlot): DraftSlot | null {
  if (slot.options.length === 0) return null;
  if (slot.options.length === 1) return { ...slot, rule: "single", options: [{ ...slot.options[0]!, isDefault: true }] };
  if (slot.options.some((o) => o.isDefault)) return slot;
  return { ...slot, options: slot.options.map((o, i) => ({ ...o, isDefault: i === 0 })) };
}

/** Takes one dish out of a place with several; the last dish takes the place with it. */
export const removeOption = (sections: Sections, slotKey: string, dishId: string): DraftSection[] =>
  mapSlots(sections, (slot) =>
    slot.key === slotKey ? tidy({ ...slot, options: slot.options.filter((o) => o.menuItemId !== dishId) }) : slot,
  );

/**
 * The new dish takes the place of the old one, with the same choice. A dish already on the menu is refused.
 * Under the title of a category only its own dishes stay: another kind of dish moves to its category.
 */
export function replaceDish(sections: Sections, slotKey: string, oldId: string, newId: string, places: DishPlaces): DraftSection[] {
  if (menuDishIds(sections).includes(newId)) return [...sections];
  const section = sections.find((s) => s.slots.some((slot) => slot.key === slotKey));
  const titleOf = places.categories.find((c) => c.slug === section?.key);
  if (titleOf && titleOf.id !== places.categoryOf(newId) && findSlot(sections, slotKey)?.options.length === 1) {
    const before = new Set(all(sections).map((s) => s.key));
    return addDish(sections, newId, places).flatMap((s) => {
      const slots = s.slots
        .filter((slot) => slot.key !== slotKey)
        .map((slot) => (before.has(slot.key) ? slot : { ...slot, key: slotKey }));
      return slots.length > 0 ? [{ ...s, slots }] : [];
    });
  }
  return mapSlots(sections, (slot) =>
    slot.key === slotKey
      ? { ...slot, options: slot.options.map((o) => (o.menuItemId === oldId ? { ...o, menuItemId: newId } : o)) }
      : slot,
  );
}

/** "Choose one": the dish becomes the choice. Alternatives: served or not, but at least one stays served. */
export const chooseOption = (sections: Sections, slotKey: string, dishId: string): DraftSection[] =>
  mapSlots(sections, (slot) => {
    if (slot.key !== slotKey || slot.rule === "single") return slot;
    if (slot.rule === "choose_one") {
      return { ...slot, options: slot.options.map((o) => ({ ...o, isDefault: o.menuItemId === dishId })) };
    }
    const options = slot.options.map((o) => (o.menuItemId === dishId ? { ...o, isDefault: !o.isDefault } : o));
    return options.some((o) => o.isDefault) ? { ...slot, options } : slot;
  });

/** Puts a place before position `index` of a section; for dropping after a drag. */
export function moveSlot(sections: Sections, slotKey: string, toSection: string, index: number): DraftSection[] {
  const slot = findSlot(sections, slotKey);
  if (!slot || !sections.some((s) => s.key === toSection)) return [...sections];
  return withoutEmpty(
    sections.map((s) => {
      const from = s.slots.findIndex((x) => x.key === slotKey);
      const rest = s.slots.filter((x) => x.key !== slotKey);
      if (s.key !== toSection) return { ...s, slots: rest };
      const at = from >= 0 && from < index ? index - 1 : index;
      return { ...s, slots: [...rest.slice(0, at), slot, ...rest.slice(at)] };
    }),
  );
}

/** One step up or down, for the buttons; past the edge of a section it goes into the next one. */
export function stepSlot(sections: Sections, slotKey: string, step: -1 | 1): DraftSection[] {
  const at = sections.findIndex((s) => s.slots.some((x) => x.key === slotKey));
  const section = sections[at];
  if (!section) return [...sections];
  const index = section.slots.findIndex((x) => x.key === slotKey);
  const target = index + step;
  if (target >= 0 && target < section.slots.length) return moveSlot(sections, slotKey, section.key, step > 0 ? target + 1 : target);
  const next = sections[at + step];
  if (!next) return [...sections];
  return moveSlot(sections, slotKey, next.key, step > 0 ? 0 : next.slots.length);
}

/** Which way a place can still move. */
export function canStep(sections: Sections, slotKey: string): { up: boolean; down: boolean } {
  const slots = all(sections);
  const at = slots.findIndex((s) => s.key === slotKey);
  return { up: at > 0, down: at >= 0 && at < slots.length - 1 };
}

/** A template or saved menu without the dishes nobody can order any more; empty places go too. */
export const withoutDishes = (sections: Sections, gone: ReadonlySet<string>): DraftSection[] =>
  gone.size === 0
    ? [...sections]
    : mapSlots(sections, (slot) => tidy({ ...slot, options: slot.options.filter((o) => !gone.has(o.menuItemId)) }));