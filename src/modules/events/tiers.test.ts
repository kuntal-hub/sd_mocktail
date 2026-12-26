import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/core/dates";
import { rs, testConfig } from "@/core/pricing/test-config";
import { priceDraft } from "@/modules/menus/draft";
import { draftFromBase, type PackageCopy, packageToPrice } from "@/modules/packages/base";
import { cheaperPackages } from "./tiers";

const today = "2026-12-26" as LocalDate;
const config = testConfig();
const pkg = (slug: string, rupees: number | null, over: Partial<PackageCopy> = {}) => ({
  slug,
  name: { en: slug, bn: slug },
  copy: {
    id: slug,
    basePricePaise: rupees === null ? null : rs(rupees),
    perPlateOffsetPaise: 0,
    minGuests: null,
    maxGuests: null,
    base: {
      cateringType: "FOOD_ONLY",
      guests: 100,
      sections: [{ key: "main", title: { en: "Main", bn: "" }, slots: ["d1", "d2"].map((id) => ({ key: id, rule: "single", options: [{ menuItemId: id, isDefault: true }], note: { en: "", bn: "" } })) }],
      components: [],
      services: [],
    },
    rules: { menu: true, premium: true, cateringType: true, guests: true, services: true, decorationTheme: true },
    discounts: [],
    ...over,
  } as PackageCopy,
});
const priceOf = (p: ReturnType<typeof pkg>, guests = 100) => priceDraft(config, { ...draftFromBase(p.copy.base), guests }, today, packageToPrice(p.copy));

describe("a cheaper package", () => {
  const mine = { guests: 100, eventDate: "" as const, result: priceOf(pkg("gold", 90000)) };

  it("names exactly the engine's difference, the biggest first", () => {
    const others = [pkg("silver", 70000), pkg("bronze", 50000), pkg("diamond", 150000)];
    const found = cheaperPackages(config, mine, others, today);
    expect(found.map((f) => f.slug)).toEqual(["bronze", "silver"]);
    for (const f of found) expect(f.savingPaise).toBe(mine.result.totalPaise! - priceOf(others.find((o) => o.slug === f.slug)!).totalPaise!);
  });

  it("leaves out what has no price or is not for this many guests", () => {
    const { rules } = pkg("x", 1).copy;
    const others = [pkg("on-request", null), pkg("large", 50000, { minGuests: 200 }), pkg("small", 50000, { maxGuests: 50 }), pkg("fixed", 50000, { rules: { ...rules, guests: false } })];
    const found = cheaperPackages(config, mine, others, today).map((f) => f.slug);
    expect(found).not.toContain("on-request");
    expect(found).not.toContain("large");
    expect(found).not.toContain("small");
    expect(cheaperPackages(config, { ...mine, guests: 120 }, [others[3]!], today)).toEqual([]);
  });

  it("compares nothing with a plan whose own price is open", () => {
    expect(cheaperPackages(config, { ...mine, result: priceOf(pkg("open", null)) }, [pkg("bronze", 50000)], today)).toEqual([]);
  });
});