import { describe, expect, it } from "vitest";
import { fromRupees as rs } from "../money";
import { commissionAmount } from "./commissions";

const figures = { agreedPaise: rs(118_000), taxPaise: rs(18_000), vendorCostPaise: rs(70_000), vendorsWithoutCost: 0 };

describe("commissions (FIN-03)", () => {
  it("is a fixed amount, or a percentage of a stated base", () => {
    expect(commissionAmount({ basis: "fixed", amountPaise: rs(5_000) }, figures)).toBe(rs(5_000));
    expect(commissionAmount({ basis: "percent", rateBp: 500, base: "agreed_price_ex_tax" }, figures)).toBe(rs(5_000));
    expect(commissionAmount({ basis: "percent", rateBp: 1_000, base: "vendor_cost" }, figures)).toBe(rs(7_000));
  });

  it("is unknown while the vendor cost is unknown, never zero", () => {
    const waiting = { ...figures, vendorsWithoutCost: 1 };
    expect(commissionAmount({ basis: "percent", rateBp: 1_000, base: "vendor_cost" }, waiting)).toBeNull();
    expect(commissionAmount({ basis: "percent", rateBp: 1_000, base: "agreed_price_ex_tax" }, waiting)).toBe(rs(10_000));
  });

  it("refuses rates and amounts that make no sense", () => {
    for (const rateBp of [0, -1, 10_001, 1.5, Number.NaN]) {
      expect(() => commissionAmount({ basis: "percent", rateBp, base: "vendor_cost" }, figures)).toThrow(RangeError);
    }
    expect(() => commissionAmount({ basis: "fixed", amountPaise: 0 }, figures)).toThrow(RangeError);
  });

  it("rounds to the nearest paisa", () => {
    const odd = { ...figures, agreedPaise: 335, taxPaise: 0 };
    expect(commissionAmount({ basis: "percent", rateBp: 1_000, base: "agreed_price_ex_tax" }, odd)).toBe(34);
  });
});
