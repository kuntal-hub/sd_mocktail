import { describe, expect, it } from "vitest";
import { balanceDueOn, monthsBetween, revenueByService, splitByWeight } from "./split";

const total = (parts: number[] | null) => (parts ?? []).reduce((n, p) => n + p, 0);

describe("splitByWeight", () => {
  it("always adds up to the amount, to the paisa", () => {
    expect(splitByWeight(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(splitByWeight(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(splitByWeight(0, [5, 5])).toEqual([0, 0]);
    for (const amount of [1, 7, 99_999_99, 1_90_000_00]) {
      expect(total(splitByWeight(amount, [3_333, 0, 12_345_67, 1, 89_99]))).toBe(amount);
    }
  });

  it("has no answer without weights, and refuses weights below zero", () => {
    expect(splitByWeight(100, [])).toBeNull();
    expect(splitByWeight(100, [0, 0])).toBeNull();
    expect(() => splitByWeight(100, [-1, 2])).toThrow(RangeError);
  });
});

describe("revenueByService", () => {
  it("adds up to the revenue of all bookings, and counts a booking once for each service", () => {
    const rows = revenueByService([
      { revenuePaise: 190_000_00, lines: [{ key: "Catering", amountPaise: 100_000_00 }, { key: "Catering", amountPaise: 50_000_00 }, { key: "Decoration", amountPaise: 50_000_00 }], fallback: "Other" },
      { revenuePaise: 10_000_00, lines: [], fallback: "Cancellation charges" },
      { revenuePaise: 5_001, lines: [{ key: "Decoration", amountPaise: 1 }], fallback: "Other" },
    ]);
    expect(rows).toEqual([
      { key: "Catering", bookings: 1, revenuePaise: 142_500_00 },
      { key: "Decoration", bookings: 2, revenuePaise: 47_500_00 + 5_001 },
      { key: "Cancellation charges", bookings: 1, revenuePaise: 10_000_00 },
    ]);
  });
});

it("monthsBetween lists every month, over a new year and from the last day of a month", () => {
  expect(monthsBetween("2026-11-30", "2027-02-01")).toEqual(["2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01"]);
  expect(monthsBetween("2026-01-31", "2026-01-31")).toEqual(["2026-01-01"]);
});

it("balanceDueOn counts back from the event", () => {
  expect(balanceDueOn("2027-01-03", 0)).toBe("2027-01-03");
  expect(balanceDueOn("2027-01-03", 7)).toBe("2026-12-27");
  expect(balanceDueOn(null, 7)).toBeNull();
});
