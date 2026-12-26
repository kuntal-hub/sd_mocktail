import { describe, expect, it } from "vitest";
import type { DraftSection } from "./draft";
import { addDish, canStep, chooseOption, type DishPlaces, menuDishIds, moveSlot, removeOption, removeSlot, replaceDish, stepSlot, withoutDishes } from "./edit";

const name = (en: string) => ({ en, bn: "" });
const places: DishPlaces = {
  categories: [
    { id: "c1", slug: "rice", name: name("Rice") },
    { id: "c2", slug: "fish", name: name("Fish") },
    { id: "c3", slug: "sweet", name: name("Sweets") },
  ],
  categoryOf: (id) => ({ pulao: "c1", rice: "c1", katla: "c2", ilish: "c2", doi: "c3", sandesh: "c3" })[id],
};
const menu = (...ids: string[]) => ids.reduce<DraftSection[]>((m, id) => addDish(m, id, places), []);
const shape = (sections: DraftSection[]) =>
  sections.map((s) => `${s.key}: ${s.slots.map((x) => x.options.map((o) => (o.isDefault ? o.menuItemId.toUpperCase() : o.menuItemId)).join("/")).join(" ")}`);
const keyOf = (sections: DraftSection[], dish: string) => sections.flatMap((s) => s.slots).find((s) => s.options.some((o) => o.menuItemId === dish))!.key;

const template: DraftSection[] = [
  { key: "starter", title: name("Starter"), slots: [{ key: "starter-1", rule: "single", options: [{ menuItemId: "ilish", isDefault: true }], note: name("") }] },
  {
    key: "main",
    title: name("Main"),
    slots: [
      { key: "main-1", rule: "single", options: [{ menuItemId: "rice", isDefault: true }], note: name("") },
      { key: "main-2", rule: "choose_one", options: ["doi", "sandesh"].map((menuItemId, i) => ({ menuItemId, isDefault: i === 0 })), note: name("") },
    ],
  },
];

describe("editing a menu (MB-03)", () => {
  it("puts dishes under their category, in the owner's order, whatever order they are added in", () => {
    expect(shape(menu("doi", "pulao", "katla", "rice"))).toEqual(["rice: PULAO RICE", "fish: KATLA", "sweet: DOI"]);
  });

  it("keeps the sections of a template and joins the nearest category", () => {
    expect(shape(addDish(template, "katla", places))[0]).toBe("starter: ILISH KATLA");
    expect(shape(addDish(template, "pulao", places))[1]).toBe("main: RICE DOI/sandesh PULAO");
  });

  it("never adds a dish twice and gives every place its own key", () => {
    const m = menu("doi", "pulao", "doi");
    expect(menuDishIds(m)).toEqual(["pulao", "doi"]);
    const emptied = addDish(removeSlot(m, keyOf(m, "pulao")), "katla", places);
    const keys = emptied.flatMap((s) => s.slots.map((x) => x.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("removes a place, and its section when nothing is left in it", () => {
    const m = menu("pulao", "doi");
    expect(shape(removeSlot(m, keyOf(m, "pulao")))).toEqual(["sweet: DOI"]);
    expect(shape(m)).toHaveLength(2); // the old menu is untouched, for undo
  });

  it("replaces a dish in its place and refuses one that is already there", () => {
    expect(shape(replaceDish(template, "main-2", "doi", "pulao", places))[1]).toBe("main: RICE PULAO/sandesh");
    expect(replaceDish(template, "main-2", "doi", "rice", places)).toEqual(template);
  });

  it("never leaves a dish under the title of another category", () => {
    const m = menu("pulao", "doi");
    const key = keyOf(m, "doi");
    const next = replaceDish(m, key, "doi", "katla", places);
    expect(shape(next)).toEqual(["rice: PULAO", "fish: KATLA"]);
    expect(keyOf(next, "katla")).toBe(key);
    expect(shape(replaceDish(m, key, "doi", "sandesh", places))).toEqual(["rice: PULAO", "sweet: SANDESH"]);
  });

  it("changes the choice, and always leaves one alternative served", () => {
    expect(shape(chooseOption(template, "main-2", "sandesh"))[1]).toBe("main: RICE doi/SANDESH");
    const both = template.map((s) => ({ ...s, slots: s.slots.map((x) => (x.key === "main-2" ? { ...x, rule: "alternatives" as const } : x)) }));
    const served = chooseOption(both, "main-2", "sandesh");
    expect(shape(served)[1]).toBe("main: RICE DOI/SANDESH");
    const one = chooseOption(served, "main-2", "doi");
    expect(shape(one)[1]).toBe("main: RICE doi/SANDESH");
    expect(chooseOption(one, "main-2", "sandesh")).toEqual(one);
  });

  it("turns a choice with one dish left into an ordinary place", () => {
    const left = removeOption(template, "main-2", "doi");
    expect(left[1]!.slots[1]).toMatchObject({ rule: "single", options: [{ menuItemId: "sandesh", isDefault: true }] });
    expect(shape(withoutDishes(template, new Set(["doi", "sandesh", "ilish"])))).toEqual(["main: RICE"]);
  });
});

describe("reordering, by drag and by buttons", () => {
  const m = menu("pulao", "rice", "katla", "doi");
  it("moves within a section to the place it was dropped", () => {
    expect(shape(moveSlot(m, keyOf(m, "pulao"), "rice", 2))[0]).toBe("rice: RICE PULAO");
    expect(shape(moveSlot(m, keyOf(m, "rice"), "rice", 0))[0]).toBe("rice: RICE PULAO");
    expect(moveSlot(m, keyOf(m, "pulao"), "rice", 1)).toEqual(m);
  });
  it("moves into another section", () => {
    expect(shape(moveSlot(m, keyOf(m, "katla"), "sweet", 1))).toEqual(["rice: PULAO RICE", "sweet: DOI KATLA"]);
  });
  it("steps past the edge of a section, both ways, and stops at the ends", () => {
    const down = stepSlot(m, keyOf(m, "rice"), 1);
    expect(shape(down)).toEqual(["rice: PULAO", "fish: RICE KATLA", "sweet: DOI"]);
    expect(shape(stepSlot(down, keyOf(down, "rice"), -1))).toEqual(shape(m));
    expect(stepSlot(m, keyOf(m, "pulao"), -1)).toEqual(m);
    expect(canStep(m, keyOf(m, "pulao"))).toEqual({ up: false, down: true });
    expect(canStep(m, keyOf(m, "doi"))).toEqual({ up: true, down: false });
  });
});
