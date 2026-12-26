import { describe, expect, it } from "vitest";
import { price } from "@/core/pricing";
import { meal, menuOf, rs, testConfig } from "@/core/pricing/test-config";
import { plateConfig, pricePlate, usualType } from "./plate-price";

const four = ["d1", "d2", "d3", "d4"];

describe("the thali on the landing page (LP-04)", () => {
  it("costs what the engine says for the same menu, with the smaller set of prices too", () => {
    const full = testConfig();
    const slim = plateConfig(full, [...four, "fuchka"]);
    const same = price(full, { guests: 200, today: "2026-12-26" as never, catering: meal("COMPLETE", menuOf(4, "fuchka"), 200) });
    expect(pricePlate(slim, [...four, "fuchka"], 200)).toEqual({ status: "PRICED", totalPaise: same.totalPaise, size: "1–6", perPlatePaise: rs(430) });
    expect(same.totalPaise).toBe(rs(430 * 200 + 6000));
  });

  it("moves to the next size with the seventh dish", () => {
    const config = testConfig();
    const dishes = Array.from({ length: 7 }, (_, i) => `d${i + 1}`);
    expect(pricePlate(config, dishes.slice(0, 6), 100)).toMatchObject({ size: "1–6", perPlatePaise: rs(450) });
    expect(pricePlate(config, dishes, 100)).toMatchObject({ size: "7–10", perPlatePaise: rs(550) });
  });

  it("is on request without rates, never 0", () => {
    const config = testConfig();
    config.catering.types.COMPLETE.cells = [];
    expect(pricePlate(config, four, 100)).toMatchObject({ status: "ON_REQUEST", totalPaise: null, perPlatePaise: null });
  });

  it("sends only the prices of the thali to the page", () => {
    const slim = plateConfig(testConfig(), four);
    expect(Object.keys(slim.dishes)).toEqual(four);
    expect(slim.services).toEqual({});
    expect(slim.catering.types.FOOD_ONLY.cells).toEqual([]);
  });

  it("uses complete catering, or the first type on offer", () => {
    const config = testConfig();
    expect(usualType(config)).toBe("COMPLETE");
    config.catering.types.COMPLETE.enabled = false;
    config.catering.types.FOOD_ONLY.enabled = false;
    expect(usualType(config)).toBe("SERVING_ONLY");
  });
});
