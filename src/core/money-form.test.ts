import { describe, expect, it } from "vitest";
import { choosePeriod } from "./finance";
import { amountInput, newRequestKey, requestKey } from "./money-form";

describe("amounts typed into a money form", () => {
  const message = (value: unknown) => amountInput.safeParse(value).error?.issues[0]?.message;

  it("takes whole paise above zero", () => {
    expect(amountInput.parse(1)).toBe(1);
    expect(amountInput.parse(1500_50)).toBe(1500_50);
  });

  it("refuses everything else", () => {
    expect(message(0)).toBe("money.errors.zero");
    for (const bad of [null, undefined, "100", -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(message(bad), String(bad)).toBe("validation.money");
    }
  });
});

it("names each submission differently", () => {
  const keys = Array.from({ length: 50 }, newRequestKey);
  expect(new Set(keys).size).toBe(50);
  expect(keys.every((k) => requestKey.safeParse(k).success)).toBe(true);
});

describe("the period a list shows", () => {
  const today = "2028-01-31";
  it("starts with this month", () => {
    expect(choosePeriod({}, today)).toEqual({ preset: "month", period: { from: "2028-01-01", to: "2028-01-31" } });
    expect(choosePeriod({ period: "nonsense" }, today).preset).toBe("month");
  });
  it("offers last month, this year and everything", () => {
    expect(choosePeriod({ period: "last_month" }, today).period).toEqual({ from: "2027-12-01", to: "2027-12-31" });
    expect(choosePeriod({ period: "last_month" }, "2028-03-31").period).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(choosePeriod({ period: "year" }, today).period).toEqual({ from: "2028-01-01", to: "2028-12-31" });
    expect(choosePeriod({ period: "all" }, today).period).toEqual({ from: null, to: null });
  });
  it("uses chosen days, open on either side, and ignores ones that make no sense", () => {
    expect(choosePeriod({ from: "2027-05-01", period: "year" }, today)).toEqual({
      preset: null,
      period: { from: "2027-05-01", to: null },
    });
    expect(choosePeriod({ from: "2027-05-02", to: "2027-05-01" }, today).preset).toBe("month");
    expect(choosePeriod({ from: "2027-02-30" }, today).preset).toBe("month");
  });
});
