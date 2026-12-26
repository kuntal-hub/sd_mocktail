import { describe, expect, it } from "vitest";
import { dishSearch, findDishes } from "./search";

const dish = (en: string, bn: string, ...keywords: string[]) => ({ name: { en, bn }, keywords });
const index = dishSearch([
  dish("Mutton Kosha", "কষা মাংস", "kosha mangsho"),
  dish("Doi Katla", "দই কাতলা"),
  dish("Mishti Doi", "মিষ্টি দই", "mishti doi"),
  dish("Baby Naan", "বেবি নান"),
  dish("Papad", "পাঁপড়"),
]);
const names = (q: string) => findDishes(index, q).map((d) => d.name.en);

describe("finding dishes (MB-01)", () => {
  it("finds a dish by Bengali, English and Latin spellings", () => {
    for (const q of ["কষা", "মাংস কষা", "kosha mangsho", "Koshaa  mangso", "mutton", "KOSHA"]) expect(names(q), q).toEqual(["Mutton Kosha"]);
    expect(names("misti")).toEqual(["Mishti Doi"]);
    expect(names("doi")).toEqual(["Doi Katla", "Mishti Doi"]);
    expect(names("nan")).toEqual(["Baby Naan"]);
  });

  it("does not care how the keyboard writes ড় or invisible joiners", () => {
    expect(names("পাঁপ\u09a1\u09bc")).toEqual(["Papad"]);
    expect(names("পাঁপ\u09dc")).toEqual(["Papad"]);
    expect(names("মিষ্\u200dটি")).toEqual(["Mishti Doi"]);
  });

  it("needs every word, and shows all dishes for an empty search", () => {
    expect(names("mutton naan")).toEqual([]);
    expect(names("  ")).toHaveLength(5);
    expect(names("(")).toHaveLength(5);
  });
});