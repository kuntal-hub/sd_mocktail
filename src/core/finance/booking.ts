import type { LocalDate } from "../dates";
import { type Paise, proportion, sum } from "../money";
import { type AssignmentStatus, isOpenAssignment } from "../workflow/assignment";
import type { BookingStatus } from "../workflow/booking";

/**
 * The money of one booking (requirements §16.2). Every screen, report and export uses these figures;
 * nothing else adds up booking money. The words shown to the owner are in definitions.ts.
 */

/** From the current accepted snapshot, plus booking fees (`withFees`). */
export interface AcceptedPrice {
  /** Selling price before discount, including tax if enabled. */
  grossPaise: Paise;
  discountPaise: Paise;
  taxPaise: Paise;
}

export type PaymentStatus = "awaiting_verification" | "verified" | "rejected" | "void";

interface MoneyRow {
  amountPaise: Paise;
  date: LocalDate;
}

/**
 * A customer payment or refund, as stored in `payments` (D-018). Money counts only when verified
 * (PAY-02); for a refund that means it has been paid out. A price reduction lowers the price from
 * the moment the owner grants it, so until it is paid the money is owed to the customer.
 */
export type CustomerMoney = MoneyRow & { status: PaymentStatus } & (
    | { type: "payment" }
    | { type: "refund"; refundKind: "cancellation" | "price_reduction" | "overpayment" }
  );

/** Money to a vendor, or an advance a vendor gave back. */
export type VendorMoney = MoneyRow & { type: "payment" | "return"; status: "recorded" | "void" };

export interface VendorCost {
  status: AssignmentStatus;
  /** Frozen on the assignment (WF-08); null while nothing is agreed. */
  agreedCostPaise: Paise | null;
  /** After a cancellation: what this vendor keeps or is still owed, as settled by the owner. */
  settledCostPaise: Paise | null;
  payments: readonly VendorMoney[];
}

export interface CommissionMoney {
  direction: "payable" | "receivable";
  amountPaise: Paise;
  status: "due" | "paid" | "void";
  /** Set once paid. */
  paidOn: LocalDate | null;
}

export interface BookingMoney {
  status: BookingStatus;
  eventDate: LocalDate;
  /** Null until the customer accepts a price. */
  price: AcceptedPrice | null;
  /** Decided by the owner when cancelling; 0 is a decision, null means it was not decided. */
  cancellationChargePaise: Paise | null;
  payments: readonly CustomerMoney[];
  vendors: readonly VendorCost[];
  commissions: readonly CommissionMoney[];
  /** Expenses linked to this booking that are not void. */
  expensesPaise: Paise;
}

export interface BookingFigures {
  grossPaise: Paise;
  discountPaise: Paise;
  /** Gross − discount. For a cancelled booking: the cancellation charge. */
  agreedPaise: Paise;
  /** Tax still collected, after the tax part of price reductions. */
  taxPaise: Paise;
  priceReductionPaise: Paise;
  receivedPaise: Paise;
  refundedPaise: Paise;
  /** Negative: money is owed to the customer. */
  customerOutstandingPaise: Paise;
  vendorCostPaise: Paise;
  vendorPaidPaise: Paise;
  /** Negative: a vendor holds more than their cost. */
  vendorOutstandingPaise: Paise;
  /** Vendors on this booking whose cost is not agreed yet, so the margin is not final. */
  vendorsWithoutCost: number;
  revenuePaise: Paise;
  grossMarginPaise: Paise;
  commissionsPayablePaise: Paise;
  commissionsReceivablePaise: Paise;
  expensesPaise: Paise;
  netProfitPaise: Paise;
}

const CANCELLED: ReadonlySet<BookingStatus> = new Set(["CANCELLED", "REFUND_PENDING", "REFUNDED"]);

export function isCancelled(status: BookingStatus): boolean {
  return CANCELLED.has(status);
}

/** The fees that count; one whose payment was made void does not. */
export function feesTotal(fees: readonly { amountPaise?: Paise | null; voidedAt?: Date | null }[]): Paise {
  return sum(fees.map((f) => (f.voidedAt ? 0 : (f.amountPaise ?? 0))));
}

/**
 * What of the received money counts towards the advance. A fee was paid for something else, such as a
 * tasting that comes on top of the bill (D-037), so its money does not hold the date.
 */
export function towardsAdvance(receivedPaise: Paise, feesPaise: Paise): Paise {
  return Math.max(0, sum([receivedPaise, -feesPaise]));
}

/** Booking fees, such as a tasting charge that is not deducted (D-037), are part of the price. */
export function withFees(price: AcceptedPrice, fees: readonly { amountPaise: Paise }[]): AcceptedPrice {
  return { ...price, grossPaise: sum([price.grossPaise, ...fees.map((f) => f.amountPaise)]) };
}

/** The tax inside a price reduction, in the same ratio as the accepted price (D-034). */
export function taxInReduction(reductionPaise: Paise, price: AcceptedPrice): Paise {
  const agreed = sum([price.grossPaise, -price.discountPaise]);
  return agreed === 0 ? 0 : proportion(reductionPaise, price.taxPaise, agreed);
}

const amounts = (rows: readonly { amountPaise: Paise }[]): Paise => sum(rows.map((r) => r.amountPaise));

/** Verified customer payments. */
export function received(payments: readonly CustomerMoney[]): Paise {
  return amounts(payments.filter((p) => p.type === "payment" && p.status === "verified"));
}

/** Refunds of every kind that have been paid out. */
export function refunded(payments: readonly CustomerMoney[]): Paise {
  return amounts(payments.filter((p) => p.type === "refund" && p.status === "verified"));
}

function priceReductions(payments: readonly CustomerMoney[]): Paise {
  return amounts(
    payments.filter(
      (p) =>
        p.type === "refund" &&
        p.refundKind === "price_reduction" &&
        (p.status === "verified" || p.status === "awaiting_verification"),
    ),
  );
}

export function vendorPaid(vendor: Pick<VendorCost, "payments">): Paise {
  return sum(
    vendor.payments
      .filter((p) => p.status === "recorded")
      .map((p) => (p.type === "return" ? -p.amountPaise : p.amountPaise)),
  );
}

/**
 * What one vendor costs. While the job stands: the agreed cost. Once it fell through (the booking or
 * this assignment was cancelled): what the owner settled, or else what the vendor has kept so far.
 * Null: the vendor may still do the job but no cost is agreed.
 */
export function vendorCost(vendor: VendorCost, bookingCancelled: boolean): Paise | null {
  const fellThrough = bookingCancelled || (vendor.status !== "completed" && !isOpenAssignment(vendor.status));
  if (fellThrough) return vendor.settledCostPaise ?? vendorPaid(vendor);
  return vendor.agreedCostPaise;
}

/** All figures of one booking. It needs an accepted price, or a decided charge once cancelled. */
export function bookingFigures(booking: BookingMoney): BookingFigures {
  const cancelled = isCancelled(booking.status);
  let grossPaise: Paise;
  let discountPaise = 0;
  let taxPaise = 0;
  let priceReductionPaise = 0;
  if (cancelled) {
    // D-035: the charge replaces the price. It carries no tax, and earlier reductions were
    // reductions of a price that no longer applies.
    if (booking.cancellationChargePaise === null) {
      throw new TypeError("a cancelled booking needs a decided charge (0 if none)");
    }
    grossPaise = booking.cancellationChargePaise;
  } else {
    if (!booking.price) throw new TypeError("a booking has no figures before its price is accepted");
    ({ grossPaise, discountPaise } = booking.price);
    priceReductionPaise = priceReductions(booking.payments);
    taxPaise = sum([booking.price.taxPaise, -taxInReduction(priceReductionPaise, booking.price)]);
  }

  const costs = booking.vendors.map((v) => vendorCost(v, cancelled));
  const commissions = (direction: CommissionMoney["direction"]) =>
    amounts(booking.commissions.filter((c) => c.direction === direction && c.status !== "void"));

  const agreedPaise = sum([grossPaise, -discountPaise]);
  const receivedPaise = received(booking.payments);
  const refundedPaise = refunded(booking.payments);
  const vendorCostPaise = sum(costs.map((c) => c ?? 0));
  const vendorPaidPaise = sum(booking.vendors.map(vendorPaid));
  const revenuePaise = sum([agreedPaise, -taxPaise, -priceReductionPaise]);
  const figures: Omit<BookingFigures, "netProfitPaise"> = {
    grossPaise,
    discountPaise,
    agreedPaise,
    taxPaise,
    priceReductionPaise,
    receivedPaise,
    refundedPaise,
    customerOutstandingPaise: sum([agreedPaise, -priceReductionPaise, -receivedPaise, refundedPaise]),
    vendorCostPaise,
    vendorPaidPaise,
    vendorOutstandingPaise: sum([vendorCostPaise, -vendorPaidPaise]),
    vendorsWithoutCost: costs.filter((c) => c === null).length,
    revenuePaise,
    grossMarginPaise: sum([revenuePaise, -vendorCostPaise]),
    commissionsPayablePaise: commissions("payable"),
    commissionsReceivablePaise: commissions("receivable"),
    expensesPaise: booking.expensesPaise,
  };
  return { ...figures, netProfitPaise: netProfit(figures) };
}

/** Money to give back to the customer; what core/workflow asks for before the refund steps. */
export function owedToCustomer(figures: Pick<BookingFigures, "customerOutstandingPaise">): Paise {
  return Math.max(0, -figures.customerOutstandingPaise);
}

export type ProfitParts = Pick<
  BookingFigures,
  | "grossPaise"
  | "discountPaise"
  | "priceReductionPaise"
  | "taxPaise"
  | "revenuePaise"
  | "vendorCostPaise"
  | "commissionsPayablePaise"
  | "commissionsReceivablePaise"
  | "expensesPaise"
>;

/**
 * Gross price − discounts − price reductions − tax − vendor cost − commissions payable + commissions
 * receivable − expenses. Always cross-checked against the short way from revenue (§16.2).
 */
export function netProfit(p: ProfitParts): Paise {
  const costs = [-p.vendorCostPaise, -p.commissionsPayablePaise, p.commissionsReceivablePaise, -p.expensesPaise];
  const long = sum([p.grossPaise, -p.discountPaise, -p.priceReductionPaise, -p.taxPaise, ...costs]);
  const short = sum([p.revenuePaise, ...costs]);
  if (long !== short) throw new Error(`net profit cross-check failed: ${long} and ${short}`);
  return long;
}
