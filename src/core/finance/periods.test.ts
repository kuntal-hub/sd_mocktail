import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays } from "../dates";
import { fromRupees as rs } from "../money";
import { BOOKING_STATUSES, type BookingStatus } from "../workflow/booking";
import type { BookingMoney } from "./booking";
import { type ExpenseMoney, summariseExpenses } from "./expenses";
import { countsInPeriod, inPeriod, monthOf, periodFigures } from "./periods";

const DECEMBER = { from: "2026-12-01", to: "2026-12-31" };
const booking = (status: BookingStatus, eventDate: string, rupees = 100_000): BookingMoney => ({
  status,
  eventDate,
  price: { grossPaise: rs(rupees), discountPaise: 0, taxPaise: 0 },
  cancellationChargePaise: rs(10_000),
  payments: [],
  vendors: [],
  commissions: [],
  expensesPaise: 0,
});
const expense = (date: string, rupees: number, over: Partial<ExpenseMoney> = {}): ExpenseMoney => ({
  category: "staff",
  amountPaise: rs(rupees),
  date,
  status: "active",
  payments: [],
  ...over,
});

describe("periods", () => {
  it("includes both days and may be open on either side", () => {
    expect(inPeriod("2026-12-01", DECEMBER)).toBe(true);
    expect(inPeriod("2026-12-31", DECEMBER)).toBe(true);
    expect(inPeriod("2027-01-01", DECEMBER)).toBe(false);
    expect(inPeriod("1999-01-01", { from: null, to: "2026-12-31" })).toBe(true);
    expect(inPeriod("2027-01-01", { from: "2026-12-31", to: null })).toBe(true);
  });

  it("knows the last day of every month", () => {
    expect(monthOf("2026-12-25")).toEqual(DECEMBER);
    expect(monthOf("2028-02-29")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthOf("2027-02-10").to).toBe("2027-02-28");
    expect(monthOf("2027-04-01").to).toBe("2027-04-30");
  });
});

describe("which bookings count (§16.2)", () => {
  const counted = (view: "actual" | "projection") =>
    BOOKING_STATUSES.filter((s) => countsInPeriod(booking(s, "2026-12-10"), DECEMBER, view));

  it("counts completed and cancelled ones in the month of the event", () => {
    expect(counted("actual")).toEqual(["COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"]);
    expect(countsInPeriod(booking("COMPLETED", "2026-11-30"), DECEMBER)).toBe(false);
  });

  it("adds confirmed upcoming ones only in the projection", () => {
    const more = counted("projection").filter((s) => !counted("actual").includes(s));
    expect(more).toEqual(["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS"]);
  });
});

describe("figures for a period", () => {
  const bookings: BookingMoney[] = [
    booking("COMPLETED", "2026-12-10"),
    booking("CANCELLED", "2026-12-12"),
    booking("CONFIRMED", "2026-12-30", 50_000),
    booking("COMPLETED", "2027-01-05"),
    { ...booking("QUOTATION_SENT", "2026-12-11"), price: null },
  ];
  const expenses = [
    expense("2026-12-01", 4_000),
    expense("2026-12-31", 1_000, { payments: [{ amountPaise: rs(400), date: "2027-01-02", byPartner: false }] }),
    expense("2026-12-15", 999, { status: "void" }),
    expense("2027-01-01", 7_000),
  ];

  it("takes bookings by event date and expenses by their own date", () => {
    expect(periodFigures(bookings, expenses, DECEMBER)).toMatchObject({
      bookings: 2,
      revenuePaise: rs(110_000),
      expensesPaise: rs(5_000),
      netProfitPaise: rs(105_000),
      customerDuePaise: rs(110_000),
      owedToCustomersPaise: 0,
    });
    expect(periodFigures(bookings, expenses, DECEMBER, "projection")).toMatchObject({
      bookings: 3,
      netProfitPaise: rs(155_000),
    });
  });

  it("keeps money owed to one customer apart from what another one owes", () => {
    const over: BookingMoney = {
      ...booking("COMPLETED", "2026-12-10"),
      payments: [{ type: "payment", amountPaise: rs(120_000), status: "verified", date: "2026-12-01" }],
    };
    expect(periodFigures([over, booking("COMPLETED", "2026-12-11")], [], DECEMBER)).toMatchObject({
      customerDuePaise: rs(100_000),
      owedToCustomersPaise: rs(20_000),
    });
  });

  it("is zero with no records", () => {
    expect(periodFigures([], [], DECEMBER)).toMatchObject({ bookings: 0, netProfitPaise: 0 });
  });

  it("adds up: twelve months make the year, and the expense report agrees", () => {
    const day = fc.integer({ min: 0, max: 364 }).map((n) => addDays("2026-01-01", n));
    const rupees = fc.integer({ min: 0, max: 1e6 });
    fc.assert(
      fc.property(
        fc.array(fc.tuple(fc.constantFrom(...BOOKING_STATUSES), day, rupees), { maxLength: 10 }),
        fc.array(fc.tuple(day, rupees), { maxLength: 10 }),
        (b, e) => {
          const all = b.map(([s, d, r]) => booking(s, d, r));
          const costs = e.map(([d, r]) => expense(d, r));
          const year = periodFigures(all, costs, { from: "2026-01-01", to: "2026-12-31" });
          const months = Array.from({ length: 12 }, (_, m) =>
            periodFigures(all, costs, monthOf(`2026-${String(m + 1).padStart(2, "0")}-15`)),
          );
          expect(months.reduce((t, m) => t + m.netProfitPaise, 0)).toBe(year.netProfitPaise);
          expect(months.reduce((t, m) => t + m.bookings, 0)).toBe(year.bookings);
          expect(summariseExpenses(costs).totalPaise).toBe(year.expensesPaise);
        },
      ),
      { numRuns: 50 },
    );
  });
});
