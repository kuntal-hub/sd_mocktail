import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  divideRounded,
  formatBp,
  formatINR,
  fromRupees,
  isPaise,
  multiply,
  parseRupees,
  percentOf,
  proportion,
  roundToRupee,
  sum,
} from "./money";

describe("formatINR", () => {
  it("uses Indian grouping with Western digits", () => {
    expect(formatINR(11_400_000)).toBe("₹1,14,000");
    expect(formatINR(0)).toBe("₹0");
    expect(formatINR(99_900)).toBe("₹999");
    expect(formatINR(100_000)).toBe("₹1,000");
    expect(formatINR(1_000_000_000)).toBe("₹1,00,00,000");
    expect(formatINR(12_345_678_900)).toBe("₹12,34,56,789");
  });

  it("shows paise only when needed, unless asked", () => {
    expect(formatINR(50)).toBe("₹0.50");
    expect(formatINR(114_005)).toBe("₹1,140.05");
    expect(formatINR(100_000, { paise: "always" })).toBe("₹1,000.00");
    expect(formatINR(100_050, { paise: "never" })).toBe("₹1,001");
    expect(formatINR(100_049, { paise: "never" })).toBe("₹1,000");
  });

  it("formats signs with ASCII characters so they paste into spreadsheets", () => {
    expect(formatINR(-2_500)).toBe("-₹25");
    expect(formatINR(2_500, { signed: true })).toBe("+₹25");
    expect(formatINR(0, { signed: true })).toBe("₹0");
    expect(formatINR(150_000, { symbol: false })).toBe("1,500");
  });

  it("refuses fractional or unsafe amounts", () => {
    expect(() => formatINR(10.5)).toThrow(RangeError);
    expect(() => formatINR(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
    expect(() => formatINR(Number.NaN)).toThrow(RangeError);
  });
});

describe("rounding (D-036)", () => {
  it("rounds lines half away from zero", () => {
    expect(divideRounded(5n, 2n)).toBe(3n);
    expect(divideRounded(-5n, 2n)).toBe(-3n);
    expect(divideRounded(4n, 3n)).toBe(1n);
    expect(divideRounded(-4n, 3n)).toBe(-1n);
    expect(() => divideRounded(1n, 0n)).toThrow(RangeError);
  });

  it("computes percentages to the nearest paisa", () => {
    expect(percentOf(100_000, 500)).toBe(5_000); // 5% of ₹1,000
    expect(percentOf(333, 1_000)).toBe(33); // 33.3 → 33
    expect(percentOf(335, 1_000)).toBe(34); // 33.5 → 34
    expect(percentOf(-335, 1_000)).toBe(-34);
    expect(percentOf(1_234_567, 1_800)).toBe(222_222); // 18% = 222222.06
  });

  it("rounds only the final total to the nearest rupee, with an adjustment line", () => {
    expect(roundToRupee(114_049)).toEqual({ total: 114_000, adjustment: -49 });
    expect(roundToRupee(114_050)).toEqual({ total: 114_100, adjustment: 50 });
    expect(roundToRupee(114_000)).toEqual({ total: 114_000, adjustment: 0 });
    expect(roundToRupee(-150)).toEqual({ total: -200, adjustment: -50 });
  });

  it("keeps rounding adjustments within half a rupee", () => {
    fc.assert(
      fc.property(fc.integer({ min: -1e12, max: 1e12 }), (p) => {
        const { total, adjustment } = roundToRupee(p);
        return total % 100 === 0 && total - adjustment === p && Math.abs(adjustment) <= 50;
      }),
    );
  });

  it("splits proportionally", () => {
    expect(proportion(100_000, 6_000, 10_000)).toBe(60_000);
    expect(proportion(100, 1, 3)).toBe(33);
    expect(proportion(200, 1, 3)).toBe(67);
  });
});

describe("arithmetic", () => {
  it("multiplies exactly and sums safely", () => {
    expect(multiply(85_000, 350)).toBe(29_750_000);
    expect(sum([100, 250, -50])).toBe(300);
    expect(sum([])).toBe(0);
    expect(() => multiply(100, 1.5)).toThrow(RangeError);
    expect(() => sum([1, 0.5])).toThrow(RangeError);
  });

  it("never produces floating-point drift", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -1e9, max: 1e9 }), { maxLength: 50 }), (list) => {
        const s = sum(list);
        return isPaise(s) && s === list.reduce((a, b) => a + b, 0);
      }),
    );
  });

  it("converts whole rupees", () => {
    expect(fromRupees(1_140)).toBe(114_000);
    expect(() => fromRupees(1.5)).toThrow(RangeError);
  });
});

describe("parseRupees", () => {
  it("accepts what people type", () => {
    expect(parseRupees("1,14,000")).toBe(11_400_000);
    expect(parseRupees("₹ 250")).toBe(25_000);
    expect(parseRupees("1140.5")).toBe(114_050);
    expect(parseRupees("1140.05")).toBe(114_005);
    expect(parseRupees("0.1")).toBe(10);
    expect(parseRupees("Rs. 99")).toBe(9_900);
    expect(parseRupees("0")).toBe(0);
  });

  it("rejects negatives, letters and extra decimals", () => {
    expect(parseRupees("-5")).toBeNull();
    expect(parseRupees("abc")).toBeNull();
    expect(parseRupees("1.234")).toBeNull();
    expect(parseRupees("")).toBeNull();
    expect(parseRupees("1e5")).toBeNull();
  });

  it("round-trips with formatINR", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e13 }), (p) => {
        return parseRupees(formatINR(p, { paise: "always" })) === p;
      }),
    );
  });
});

describe("formatBp", () => {
  it("formats basis points as a percentage", () => {
    expect(formatBp(500)).toBe("5%");
    expect(formatBp(1_250)).toBe("12.5%");
    expect(formatBp(1_205)).toBe("12.05%");
    expect(formatBp(-50)).toBe("-0.5%");
    expect(formatBp(10_000)).toBe("100%");
  });
});
