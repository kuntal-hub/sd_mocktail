import { describe, expect, it } from "vitest";
import { fromRupees as rs } from "../money";
import { type ExpenseMoney, expenseDue, expensePaymentStatus, summariseExpenses } from "./expenses";

const pay = (rupees: number, byPartner = false) => ({ amountPaise: rs(rupees), date: "2026-12-10", byPartner });
const expense = (over: Partial<ExpenseMoney>): ExpenseMoney => ({
  category: "staff",
  amountPaise: rs(1_000),
  date: "2026-12-10",
  status: "active",
  payments: [],
  ...over,
});

describe("expenses (§16.1)", () => {
  it("knows how much is still to pay", () => {
    expect(expensePaymentStatus(expense({}))).toBe("unpaid");
    expect(expensePaymentStatus(expense({ payments: [pay(999)] }))).toBe("part_paid");
    expect(expensePaymentStatus(expense({ payments: [pay(400), pay(600, true)] }))).toBe("paid");
    expect(expenseDue(expense({ payments: [pay(400)] }))).toBe(rs(600));
  });

  it("adds up by category and by date without void ones", () => {
    const summary = summariseExpenses([
      expense({ payments: [pay(1_000)] }),
      expense({ category: "transport", amountPaise: rs(2_500), date: "2026-12-02" }),
      expense({ category: "transport", amountPaise: rs(500) }),
      expense({ category: "marketing", amountPaise: rs(90_000), status: "void" }),
    ]);
    expect(summary).toEqual({
      count: 3,
      totalPaise: rs(4_000),
      paidPaise: rs(1_000),
      duePaise: rs(3_000),
      byCategory: [
        { category: "transport", count: 2, totalPaise: rs(3_000) },
        { category: "staff", count: 1, totalPaise: rs(1_000) },
      ],
      byDate: [
        { date: "2026-12-02", count: 1, totalPaise: rs(2_500) },
        { date: "2026-12-10", count: 2, totalPaise: rs(1_500) },
      ],
    });
  });
});
