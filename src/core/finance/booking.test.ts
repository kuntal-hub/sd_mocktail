import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fromRupees as rs } from "../money";
import { BOOKING_STATUSES } from "../workflow/booking";
import {
  type BookingMoney,
  bookingFigures,
  type CustomerMoney,
  isCancelled,
  netProfit,
  owedToCustomer,
  taxInReduction,
  type VendorCost,
  type VendorMoney,
  withFees,
} from "./booking";

const DAY = "2026-12-20";
const paid = (rupees: number, status: CustomerMoney["status"] = "verified"): CustomerMoney => ({
  type: "payment",
  amountPaise: rs(rupees),
  status,
  date: DAY,
});
const refund = (
  refundKind: "cancellation" | "price_reduction" | "overpayment",
  rupees: number,
  status: CustomerMoney["status"] = "verified",
): CustomerMoney => ({ type: "refund", refundKind, amountPaise: rs(rupees), status, date: DAY });
const toVendor = (rupees: number, over: Partial<VendorMoney> = {}): VendorMoney => ({
  type: "payment",
  amountPaise: rs(rupees),
  status: "recorded",
  date: DAY,
  ...over,
});
const vendor = (over: Partial<VendorCost> = {}): VendorCost => ({
  status: "completed",
  agreedCostPaise: rs(120_000),
  settledCostPaise: null,
  payments: [toVendor(70_000)],
  ...over,
});
const booking = (over: Partial<BookingMoney> = {}): BookingMoney => ({
  status: "COMPLETED",
  eventDate: DAY,
  price: { grossPaise: rs(200_000), discountPaise: rs(10_000), taxPaise: 0 },
  cancellationChargePaise: null,
  payments: [paid(50_000), paid(60_000)],
  vendors: [vendor()],
  commissions: [],
  expensesPaise: 0,
  ...over,
});

describe("the required examples (§16.2)", () => {
  it("advance and partial payment, then the final payment", () => {
    const first = bookingFigures(booking());
    expect(first.agreedPaise).toBe(rs(190_000));
    expect(first.customerOutstandingPaise).toBe(rs(80_000));
    expect(first.vendorOutstandingPaise).toBe(rs(50_000));
    expect(first.grossMarginPaise).toBe(rs(70_000));

    const settled = bookingFigures(booking({ payments: [paid(50_000), paid(60_000), paid(80_000)] }));
    expect(settled.customerOutstandingPaise).toBe(0);
  });

  it("expenses, a commission and a price reduction that has been paid", () => {
    const figures = bookingFigures(
      booking({
        payments: [paid(50_000), paid(60_000), paid(80_000), refund("price_reduction", 3_000)],
        commissions: [{ direction: "payable", amountPaise: rs(5_000), status: "due", paidOn: null }],
        expensesPaise: rs(8_000),
      }),
    );
    expect(figures.netProfitPaise).toBe(rs(54_000));
    expect(figures.grossMarginPaise).toBe(rs(67_000));
    expect(figures.customerOutstandingPaise).toBe(0);
  });

  it("tax test: tax collected is not revenue", () => {
    const figures = bookingFigures(
      booking({
        price: { grossPaise: rs(118_000), discountPaise: 0, taxPaise: rs(18_000) },
        vendors: [vendor({ agreedCostPaise: rs(70_000) })],
      }),
    );
    expect(figures.agreedPaise).toBe(rs(118_000));
    expect(figures.revenuePaise).toBe(rs(100_000));
    expect(figures.grossMarginPaise).toBe(rs(30_000));
  });

  it("cancellation test: the charge is kept, the rest goes back", () => {
    const cancelled = booking({
      status: "CANCELLED",
      cancellationChargePaise: rs(10_000),
      payments: [paid(30_000)],
      vendors: [],
    });
    const figures = bookingFigures(cancelled);
    expect(owedToCustomer(figures)).toBe(rs(20_000));
    expect(figures.revenuePaise).toBe(rs(10_000));
    expect(figures.netProfitPaise).toBe(rs(10_000));
    // Paying it back changes what is owed, not the profit.
    const after = bookingFigures({
      ...cancelled,
      status: "REFUNDED",
      payments: [paid(30_000), refund("cancellation", 20_000)],
    });
    expect(owedToCustomer(after)).toBe(0);
    expect(after.netProfitPaise).toBe(rs(10_000));
  });
});

describe("what counts", () => {
  it("counts only verified payments (PAY-02)", () => {
    const only = bookingFigures(booking({ payments: [paid(50_000)] }));
    for (const status of ["awaiting_verification", "rejected", "void"] as const) {
      const payments = [paid(50_000), paid(60_000, status), refund("overpayment", 10, status)];
      expect(bookingFigures(booking({ payments }))).toEqual(only);
    }
  });

  it("owes a granted price reduction until it is paid, and then no more", () => {
    const withReduction = (status: CustomerMoney["status"]) =>
      bookingFigures(booking({ payments: [paid(190_000), refund("price_reduction", 3_000, status)] }));
    expect(withReduction("awaiting_verification")).toMatchObject({
      customerOutstandingPaise: rs(-3_000),
      revenuePaise: rs(187_000),
    });
    expect(withReduction("verified")).toMatchObject({ customerOutstandingPaise: 0, revenuePaise: rs(187_000) });
    expect(withReduction("void")).toMatchObject({ customerOutstandingPaise: 0, revenuePaise: rs(190_000) });
  });

  it("returning an overpayment changes no profit", () => {
    const over = booking({ payments: [paid(195_000)] });
    expect(owedToCustomer(bookingFigures(over))).toBe(rs(5_000));
    const back = bookingFigures({ ...over, payments: [paid(195_000), refund("overpayment", 5_000)] });
    expect(back.customerOutstandingPaise).toBe(0);
    expect(back.netProfitPaise).toBe(bookingFigures(over).netProfitPaise);
  });

  it("splits a price reduction between price and tax (D-034)", () => {
    const price = { grossPaise: rs(118_000), discountPaise: 0, taxPaise: rs(18_000) };
    expect(taxInReduction(rs(11_800), price)).toBe(rs(1_800));
    const figures = bookingFigures(booking({ price, payments: [refund("price_reduction", 11_800)], vendors: [] }));
    expect(figures.taxPaise).toBe(rs(16_200));
    expect(figures.revenuePaise).toBe(rs(90_000));
    expect(taxInReduction(100, { grossPaise: 0, discountPaise: 0, taxPaise: 0 })).toBe(0);
  });

  it("adds booking fees to the price (D-037)", () => {
    const price = withFees({ grossPaise: rs(100), discountPaise: 0, taxPaise: 0 }, [{ amountPaise: rs(5) }]);
    expect(price.grossPaise).toBe(rs(105));
  });

  it("leaves out void rows and counts receivable commissions as income", () => {
    const payments = [toVendor(70_000), toVendor(9_000, { status: "void" }), toVendor(5_000, { type: "return" })];
    const figures = bookingFigures(
      booking({
        vendors: [vendor({ payments })],
        commissions: [
          { direction: "payable", amountPaise: rs(1_000), status: "void", paidOn: null },
          { direction: "receivable", amountPaise: rs(2_000), status: "paid", paidOn: DAY },
        ],
      }),
    );
    expect(figures.vendorPaidPaise).toBe(rs(65_000));
    expect(figures.commissionsPayablePaise).toBe(0);
    expect(figures.netProfitPaise).toBe(rs(72_000));
  });
});

describe("vendor cost", () => {
  const cancelled = { status: "CANCELLED", cancellationChargePaise: rs(10_000), payments: [] } as const;

  it("is only what vendors kept or are still owed once the booking is cancelled", () => {
    const advance = { status: "cancelled", payments: [toVendor(4_000)] } as const;
    expect(bookingFigures(booking({ ...cancelled, vendors: [vendor(advance)] }))).toMatchObject({
      vendorCostPaise: rs(4_000),
      vendorOutstandingPaise: 0,
      netProfitPaise: rs(6_000),
    });
    const settled = vendor({ ...advance, settledCostPaise: rs(7_000) });
    expect(bookingFigures(booking({ ...cancelled, vendors: [settled] })).vendorOutstandingPaise).toBe(rs(3_000));
  });

  it("follows the same rule for one vendor who dropped out of a booking that went on", () => {
    const dropped = vendor({ status: "cancelled", payments: [toVendor(2_000)] });
    expect(bookingFigures(booking({ vendors: [vendor(), dropped] })).vendorCostPaise).toBe(rs(122_000));
  });

  it("says when a cost is not agreed yet instead of treating it as nothing", () => {
    const open = vendor({ status: "accepted", agreedCostPaise: null, payments: [] });
    expect(bookingFigures(booking({ status: "CONFIRMED", vendors: [vendor(), open] })).vendorsWithoutCost).toBe(1);
    const refused = vendor({ status: "rejected", agreedCostPaise: null, payments: [] });
    expect(bookingFigures(booking({ vendors: [refused] })).vendorsWithoutCost).toBe(0);
  });
});

describe("missing decisions", () => {
  it("refuses a booking without an accepted price and a cancellation without a charge", () => {
    expect(() => bookingFigures(booking({ price: null }))).toThrow(TypeError);
    expect(() => bookingFigures(booking({ status: "CANCELLED" }))).toThrow(TypeError);
    // An enquiry closed before any price: the owner decided on no charge.
    const closed = booking({ status: "CANCELLED", price: null, cancellationChargePaise: 0, payments: [], vendors: [] });
    expect(bookingFigures(closed).netProfitPaise).toBe(0);
  });
});

describe("for any booking", () => {
  const amount = fc.integer({ min: 0, max: 1e10 });
  const day = fc.constant(DAY);
  const paymentStatus = fc.constantFrom("awaiting_verification", "verified", "rejected", "void");
  const payment = fc.record({ type: fc.constant("payment"), amountPaise: amount, status: paymentStatus, date: day });
  const refunds = fc.record({
    type: fc.constant("refund"),
    refundKind: fc.constantFrom("cancellation", "price_reduction", "overpayment"),
    amountPaise: fc.integer({ min: 0, max: 1e6 }),
    status: paymentStatus,
    date: day,
  });
  const vendorPayment = fc.record({
    type: fc.constantFrom("payment", "return"),
    amountPaise: amount,
    status: fc.constantFrom("recorded", "void"),
    date: day,
  });
  const price = fc
    .tuple(amount, fc.integer({ min: 0, max: 10_000 }), fc.integer({ min: 0, max: 2_800 }))
    .map(([base, off, tax]) => {
      const discountPaise = Math.floor((base * off) / 10_000);
      const taxPaise = Math.floor(((base - discountPaise) * tax) / 10_000);
      return { grossPaise: base + taxPaise, discountPaise, taxPaise };
    });
  const anyBooking = fc.record({
    status: fc.constantFrom(...BOOKING_STATUSES),
    eventDate: day,
    price,
    cancellationChargePaise: amount,
    payments: fc.array(fc.oneof(payment, refunds), { maxLength: 6 }),
    vendors: fc.array(
      fc.record({
        status: fc.constantFrom("accepted", "assigned", "completed", "cancelled", "rejected"),
        agreedCostPaise: fc.option(amount),
        settledCostPaise: fc.option(amount),
        payments: fc.array(vendorPayment, { maxLength: 3 }),
      }),
      { maxLength: 3 },
    ),
    commissions: fc.array(
      fc.record({
        direction: fc.constantFrom("payable", "receivable"),
        amountPaise: amount,
        status: fc.constantFrom("due", "paid", "void"),
        paidOn: fc.constant(null),
      }),
      { maxLength: 3 },
    ),
    expensesPaise: amount,
  }) as fc.Arbitrary<BookingMoney>;

  it("net profit is the same both ways, in whole paise (cross-check)", () => {
    fc.assert(
      fc.property(anyBooking, (b) => {
        const f = bookingFigures(b);
        for (const value of Object.values(f)) expect(Number.isSafeInteger(value)).toBe(true);
        expect(f.netProfitPaise).toBe(
          f.revenuePaise - f.vendorCostPaise - f.commissionsPayablePaise + f.commissionsReceivablePaise - f.expensesPaise,
        );
        expect(f.grossMarginPaise).toBe(f.revenuePaise - f.vendorCostPaise);
        if (isCancelled(b.status)) expect(f.revenuePaise).toBe(b.cancellationChargePaise);
      }),
    );
  });

  it("money received and given back never changes profit", () => {
    fc.assert(
      fc.property(anyBooking, amount, (b, more) => {
        const extra: CustomerMoney[] = [
          { type: "payment", amountPaise: more, status: "verified", date: DAY },
          { type: "refund", refundKind: "overpayment", amountPaise: more, status: "verified", date: DAY },
        ];
        const before = bookingFigures(b);
        const after = bookingFigures({ ...b, payments: [...b.payments, ...extra] });
        expect(after.netProfitPaise).toBe(before.netProfitPaise);
        expect(after.customerOutstandingPaise).toBe(before.customerOutstandingPaise);
      }),
    );
  });

  it("stops when the two ways disagree", () => {
    const f = bookingFigures(booking());
    expect(() => netProfit({ ...f, revenuePaise: f.revenuePaise + 1 })).toThrow(/cross-check/);
  });
});
