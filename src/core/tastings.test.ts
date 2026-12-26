import { describe, expect, it } from "vitest";
import { feesTotal, towardsAdvance } from "./finance";
import { answerToTasting, mayMoveTasting, TASTING_STATUSES } from "./tastings";

describe("an answer to a tasting", () => {
  const wish = { date: "2027-01-10", time: "11:00", chargePaise: 50_000 };

  it("is a yes only for their own time and no more than they were told", () => {
    expect(answerToTasting(wish, wish)).toBe("approved");
    expect(answerToTasting(wish, { ...wish, chargePaise: 0 })).toBe("approved");
    expect(answerToTasting(wish, { ...wish, chargePaise: 50_001 })).toBe("proposed");
    expect(answerToTasting(wish, { ...wish, time: "11:30" })).toBe("proposed");
    expect(answerToTasting(wish, { ...wish, date: "2027-01-11" })).toBe("proposed");
  });

  it("never lets a charge through that nobody was told", () => {
    expect(answerToTasting({ ...wish, chargePaise: null }, { ...wish, chargePaise: 1 })).toBe("proposed");
    expect(answerToTasting({ ...wish, chargePaise: null }, { ...wish, chargePaise: 0 })).toBe("approved");
  });
});

describe("who may move a tasting", () => {
  it("keeps the two sides apart", () => {
    expect(mayMoveTasting("requested", "approved", "customer")).toBe(false);
    expect(mayMoveTasting("requested", "cancelled", "owner")).toBe(false);
    expect(mayMoveTasting("proposed", "approved", "customer")).toBe(true);
    expect(mayMoveTasting("proposed", "approved", "owner")).toBe(true);
    expect(mayMoveTasting("approved", "completed", "customer")).toBe(false);
  });

  it("lets nothing happen after the end", () => {
    for (const from of ["declined", "completed", "cancelled"] as const) {
      for (const to of TASTING_STATUSES) {
        expect(mayMoveTasting(from, to, "owner") || mayMoveTasting(from, to, "customer")).toBe(false);
      }
    }
  });
});

describe("fees of a booking", () => {
  it("counts only those whose payment stands", () => {
    expect(feesTotal([])).toBe(0);
    expect(feesTotal([{ amountPaise: 50_000 }, { amountPaise: 20_000, voidedAt: new Date() }, { amountPaise: 1_000, voidedAt: null }])).toBe(51_000);
  });

  it("does not let money for a fee hold the date", () => {
    expect(towardsAdvance(150_000, 50_000)).toBe(100_000);
    expect(towardsAdvance(20_000, 50_000)).toBe(0);
  });
});
