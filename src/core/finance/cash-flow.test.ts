import { describe, expect, it } from "vitest";
import { fromRupees as rs } from "../money";
import { type CashSources, cashFlow } from "./cash-flow";

const DECEMBER = { from: "2026-12-01", to: "2026-12-31" };
const IN = "2026-12-10";
const LATER = "2027-01-10";
const none: CashSources = { payments: [], vendorPayments: [], expenses: [], commissions: [], partners: [] };

describe("cash flow (§16.2)", () => {
  it("counts money on the day it moved, and nothing that did not move", () => {
    const flow = cashFlow(
      {
        payments: [
          { type: "payment", amountPaise: rs(50_000), status: "verified", date: IN },
          { type: "payment", amountPaise: rs(60_000), status: "verified", date: LATER },
          { type: "payment", amountPaise: rs(9), status: "awaiting_verification", date: IN },
          { type: "refund", refundKind: "price_reduction", amountPaise: rs(3_000), status: "verified", date: IN },
          { type: "refund", refundKind: "cancellation", amountPaise: rs(9), status: "awaiting_verification", date: IN },
        ],
        vendorPayments: [
          { type: "payment", amountPaise: rs(20_000), status: "recorded", date: IN },
          { type: "return", amountPaise: rs(5_000), status: "recorded", date: IN },
          { type: "payment", amountPaise: rs(9), status: "void", date: IN },
        ],
        expenses: [
          {
            category: "staff",
            amountPaise: rs(8_000),
            date: "2026-11-30",
            status: "active",
            payments: [
              { amountPaise: rs(2_000), date: IN, byPartner: false },
              { amountPaise: rs(4_000), date: IN, byPartner: true },
              { amountPaise: rs(1_000), date: LATER, byPartner: false },
            ],
          },
          {
            category: "staff",
            amountPaise: rs(9),
            date: IN,
            status: "void",
            payments: [{ amountPaise: rs(9), date: IN, byPartner: false }],
          },
        ],
        commissions: [
          { direction: "payable", amountPaise: rs(5_000), status: "paid", paidOn: IN },
          { direction: "payable", amountPaise: rs(9), status: "due", paidOn: null },
          { direction: "receivable", amountPaise: rs(1_000), status: "paid", paidOn: IN },
        ],
        partners: [],
      },
      DECEMBER,
    );
    expect(flow).toEqual({
      customersInPaise: rs(50_000),
      refundsOutPaise: rs(3_000),
      vendorsOutPaise: rs(15_000),
      expensesOutPaise: rs(2_000),
      commissionsInPaise: rs(1_000),
      commissionsOutPaise: rs(5_000),
      businessNetPaise: rs(26_000),
      partnersInPaise: 0,
      partnersOutPaise: 0,
      netPaise: rs(26_000),
    });
  });

  it("keeps partner money in its own lines, and only when cash moved", () => {
    const row = { date: IN, status: "active" } as const;
    const flow = cashFlow(
      {
        ...none,
        partners: [
          { ...row, type: "contribution", direction: "in", amountPaise: rs(100) },
          { ...row, type: "withdrawal", direction: "out", amountPaise: rs(30) },
          { ...row, type: "settlement", direction: "out", amountPaise: rs(20) },
          { ...row, type: "distribution", direction: "in", amountPaise: rs(999) },
          { ...row, type: "expense_paid_personally", direction: "in", amountPaise: rs(999) },
          { ...row, type: "contribution", direction: "in", amountPaise: rs(999), status: "void" },
        ],
      },
      DECEMBER,
    );
    expect(flow).toMatchObject({ businessNetPaise: 0, partnersInPaise: rs(100), partnersOutPaise: rs(50), netPaise: rs(50) });
  });
});
