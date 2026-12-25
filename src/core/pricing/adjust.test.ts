import { describe, expect, it } from "vitest";
import { fromRupees } from "../money";
import { adjustPrice } from "./adjust";
import { MAX_PRICE_PAISE } from "./types";

describe("changing prices by a percentage (§9.2)", () => {
  it.each([
    [400, 500, 420],
    [400, -1000, 360],
    [333, 500, 350], // 349.65
    [0, 5000, 0],
    [400, -10_000, 0],
  ])("₹%i by %i basis points is ₹%i", (from, bp, to) => {
    expect(adjustPrice(fromRupees(from), bp)).toBe(fromRupees(to));
  });

  it("never invents a price for an empty cell and never leaves the allowed range", () => {
    expect(adjustPrice(null, 500)).toBeNull();
    expect(adjustPrice(MAX_PRICE_PAISE, 100)).toBeNull();
    expect(adjustPrice(100, -20_000)).toBeNull();
  });
});
