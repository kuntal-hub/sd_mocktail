import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fromRupees as rs } from "../money";
import {
  agreementForPeriod,
  agreementOn,
  allocate,
  areValidShares,
  ENTRY_DIRECTION,
  exceedsUndistributed,
  PARTNER_ENTRY_TYPES,
  type PartnerEntry,
  partnerTotals,
  settlementFor,
  undistributedProfit,
} from "./partners";

const share = (partnerId: string, percentBp: number) => ({ partnerId, percentBp });
const entry = (type: PartnerEntry["type"], rupees: number, over: Partial<PartnerEntry> = {}): PartnerEntry => ({
  type,
  direction: type === "settlement" ? "out" : ENTRY_DIRECTION[type],
  amountPaise: rs(rupees),
  date: "2026-12-10",
  status: "active",
  ...over,
});

describe("sharing out profit", () => {
  it("PTR-06: 40,000 at 60/40 gives 24,000 and 16,000", () => {
    const result = allocate(rs(40_000), [share("a", 6_000), share("b", 4_000)]);
    expect(result.map((r) => r.amountPaise)).toEqual([rs(24_000), rs(16_000)]);
    expect(exceedsUndistributed(rs(40_000), undistributedProfit(rs(54_000), []))).toBe(false);
  });

  it("gives leftover paise to the largest remainders, first in the list on a tie", () => {
    const thirds = [share("a", 3_333), share("b", 3_333), share("c", 3_334)];
    expect(allocate(100, thirds).map((r) => r.amountPaise)).toEqual([33, 33, 34]);
    const equal = [share("a", 2_500), share("b", 2_500), share("c", 2_500), share("d", 2_500)];
    expect(allocate(2, equal).map((r) => r.amountPaise)).toEqual([1, 1, 0, 0]);
    expect(allocate(0, equal).map((r) => r.amountPaise)).toEqual([0, 0, 0, 0]);
  });

  it("always adds up to the amount, and nobody is off by a whole paisa", () => {
    const shares = fc
      .uniqueArray(fc.integer({ min: 1, max: 9_999 }), { minLength: 0, maxLength: 7 })
      .map((cuts) => [0, ...cuts.sort((a, b) => a - b), 10_000])
      .map((cuts) => cuts.slice(1).map((c, i) => share(String(i), c - cuts[i]!)));
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e14 }), shares, (amount, list) => {
        const result = allocate(amount, list);
        expect(result.reduce((t, r) => t + BigInt(r.amountPaise), 0n)).toBe(BigInt(amount));
        for (const r of result) {
          const off = BigInt(r.amountPaise) * 10_000n - BigInt(amount) * BigInt(r.percentBp);
          expect(off > -10_000n && off < 10_000n).toBe(true);
        }
      }),
    );
  });

  it("refuses shares that are not a complete agreement (PTR-03)", () => {
    const bad = [
      [],
      [share("a", 9_999)],
      [share("a", 6_000), share("b", 4_001)],
      [share("a", 10_000), share("b", 0)],
      [share("a", 5_000), share("a", 5_000)],
      [share("a", 5_000.5), share("b", 4_999.5)],
    ];
    for (const shares of bad) {
      expect(areValidShares(shares)).toBe(false);
      expect(() => allocate(100, shares)).toThrow(RangeError);
    }
    expect(() => allocate(-1, [share("a", 10_000)])).toThrow(RangeError);
  });
});

describe("dated agreements", () => {
  const old = { id: "old", effectiveFrom: "2026-01-01" };
  const next = { id: "next", effectiveFrom: "2026-07-01" };

  it("uses the one in force on the day", () => {
    expect(agreementOn([next, old], "2026-06-30")).toBe(old);
    expect(agreementOn([old, next], "2026-07-01")).toBe(next);
    expect(agreementOn([old, next], "2025-12-31")).toBeNull();
  });

  it("covers a period only when the shares did not change inside it", () => {
    expect(agreementForPeriod([old, next], { from: "2026-06-01", to: "2026-06-30" })).toEqual({ agreement: old });
    expect(agreementForPeriod([old, next], { from: "2026-07-01", to: "2026-07-31" })).toEqual({ agreement: next });
    expect(agreementForPeriod([old, next], { from: "2026-06-01", to: "2026-07-31" })).toEqual({ problem: "changed", on: "2026-07-01" });
    expect(agreementForPeriod([old], { from: "2025-01-01", to: "2025-12-31" })).toEqual({ problem: "none" });
    expect(agreementForPeriod([old], { from: "2025-12-01", to: "2026-01-31" })).toEqual({ problem: "changed", on: "2026-01-01" });
    expect(agreementForPeriod([next], { from: "2026-07-01", to: "2026-07-01" })).toEqual({ agreement: next });
  });
});

describe("undistributed profit (PTR-04)", () => {
  it("counts confirmed distributions only and warns above it", () => {
    const left = undistributedProfit(rs(54_000), [
      { amountPaise: rs(40_000), status: "confirmed" },
      { amountPaise: rs(10_000), status: "void" },
      { amountPaise: rs(10_000), status: "draft" },
    ]);
    expect(left).toBe(rs(14_000));
    expect(exceedsUndistributed(rs(14_000), left)).toBe(false);
    expect(exceedsUndistributed(rs(14_000) + 1, left)).toBe(true);
    expect(exceedsUndistributed(1, undistributedProfit(rs(-5), []))).toBe(true);
  });
});

describe("the partner ledger (PTR-05)", () => {
  it("has no kind of entry for vendor payments", () => {
    expect(PARTNER_ENTRY_TYPES.filter((t) => t.includes("vendor"))).toEqual([]);
  });

  it("adds up what the business holds for a partner", () => {
    const totals = partnerTotals([
      entry("contribution", 100_000),
      entry("withdrawal", 30_000),
      entry("expense_paid_personally", 5_000),
      entry("distribution", 24_000),
      entry("contribution", 999, { status: "void" }),
    ]);
    expect(totals).toEqual({
      contributedPaise: rs(100_000),
      withdrawnPaise: rs(30_000),
      expensesPaidPaise: rs(5_000),
      distributedPaise: rs(24_000),
      settledPaise: 0,
      balancePaise: rs(99_000),
    });
  });

  it("settles a balance to zero, whichever way it stands", () => {
    for (const entries of [[entry("contribution", 700)], [entry("withdrawal", 700)]]) {
      const { balancePaise } = partnerTotals(entries);
      const settle = settlementFor(balancePaise)!;
      const after = partnerTotals([...entries, { ...entry("settlement", 0), ...settle }]);
      expect(after.balancePaise).toBe(0);
    }
    expect(settlementFor(0)).toBeNull();
    expect(partnerTotals([entry("settlement", 5), entry("settlement", 2, { direction: "in" })]).settledPaise).toBe(rs(3));
  });
});
