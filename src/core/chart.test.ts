import { expect, it } from "vitest";
import { moneyTicks, shortRupees } from "./chart";

it("moneyTicks covers the largest value with a few round steps", () => {
  expect(moneyTicks(190_000_00)).toEqual([0, 50_000_00, 100_000_00, 150_000_00, 200_000_00]);
  for (const value of [0, 1, 99, 100, 12_345, 999_99, 1_000_00, 7_77_777_77, 3_33_33_333_00]) {
    const ticks = moneyTicks(value);
    expect(ticks[0]).toBe(0);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(value);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(ticks.length).toBeLessThanOrEqual(6);
    expect(ticks.every(Number.isInteger)).toBe(true);
  }
});

it("shortRupees counts in thousand, lakh and crore", () => {
  expect([500_00, 50_000_00, 1_50_000_00, 2_00_00_000_00].map(shortRupees)).toEqual(["₹500", "₹50K", "₹1.5L", "₹2Cr"]);
});
