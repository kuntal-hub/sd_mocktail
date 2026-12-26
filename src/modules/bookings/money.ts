import type { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import { bookingFigures, type BookingMoney, feesTotal, isCancelled, towardsAdvance, withFees } from "@/core/finance";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { VendorAssignment, type VendorAssignmentDoc } from "@/modules/assignments/model";
import { commissionMoney } from "@/modules/commissions/queries";
import { Expense } from "@/modules/expenses/model";
import { customerMoney } from "@/modules/payments/queries";
import { vendorMoney } from "@/modules/vendorPayments/queries";
import { Booking, type BookingDoc } from "./model";

/** Everything core/finance needs about these bookings, read together. Owner only: every figure starts here. */
export async function loadBookingsMoney(ctx: BusinessContext, bookings: readonly BookingDoc[]): Promise<Map<string, BookingMoney>> {
  const ids: Types.ObjectId[] = bookings.map((b) => b._id);
  const [payments, assignments, expenses, toVendors, commissions] = await Promise.all([
    customerMoney(ctx, ids),
    scoped(VendorAssignment, ctx).find({ bookingId: { $in: ids } }),
    scoped(Expense, ctx).find({ bookingId: { $in: ids }, status: "active" }),
    vendorMoney(ctx, ids),
    commissionMoney(ctx, ids),
  ]);
  return new Map(
    bookings.map((b) => {
      const id = b._id.toHexString();
      const accepted = b.agreedPricePaise !== null && b.agreedPricePaise !== undefined;
      return [
        id,
        {
          status: b.status,
          // Without a day the booking counts where it was agreed; the owner is asked for the day before it is completed.
          eventDate: b.eventDate ?? toLocalDate(b.createdAt),
          price: accepted ? withFees({ grossPaise: b.grossPricePaise ?? 0, discountPaise: b.discountPaise ?? 0, taxPaise: b.taxPaise ?? 0 }, [{ amountPaise: feesTotal(b.fees) }]) : null,
          cancellationChargePaise: b.cancellation?.chargePaise ?? null,
          payments: payments.get(id) ?? [],
          vendors: (assignments as VendorAssignmentDoc[])
            .filter((a) => a.bookingId.equals(b._id))
            .map((a) => ({ status: a.status, agreedCostPaise: a.agreedCostPaise ?? null, settledCostPaise: a.settledCostPaise ?? null, payments: toVendors.get(a._id.toHexString()) ?? [] })),
          commissions: commissions.get(id) ?? [],
          expensesPaise: expenses.filter((e) => e.bookingId?.equals(b._id)).reduce((n, e) => n + e.amountPaise!, 0),
        } satisfies BookingMoney,
      ];
    }),
  );
}

export async function loadBookingMoney(ctx: BusinessContext, booking: BookingDoc): Promise<BookingMoney> {
  return (await loadBookingsMoney(ctx, [booking])).get(booking._id.toHexString())!;
}

/** Owner only: the figures of one booking for its page. Null until a price is accepted or it is cancelled. */
export interface CaseMoney {
  cancelled: boolean;
  agreedPaise: number;
  /** part of the agreed price: tastings that come on top of the bill */
  feesPaise: number;
  receivedPaise: number;
  /** negative: money is owed to the customer */
  outstandingPaise: number;
  advanceLeftPaise: number;
  vendorCostPaise: number;
  vendorPaidPaise: number;
  commissionsPayablePaise: number;
  commissionsReceivablePaise: number;
  expensesPaise: number;
  priceReductionPaise: number;
  refundedPaise: number;
  grossMarginPaise: number;
  leftPaise: number;
  leftBp: number | null;
  /** a vendor or a service still has no agreed cost, so what is left is not final */
  costsMissing: boolean;
}

export async function getCaseMoney(owner: BusinessContext, id: string): Promise<CaseMoney | null> {
  await connectDb();
  const booking = (await scoped(Booking, owner).findById(id)) as BookingDoc | null;
  if (!booking) return null;
  const money = await loadBookingMoney(owner, booking);
  const cancelled = isCancelled(booking.status);
  if (cancelled ? money.cancellationChargePaise === null : money.price === null) return null;
  const f = bookingFigures(money);
  const noCostYet = booking.services.some((s) => s.fulfilment !== "in_house") && money.vendors.every((v) => v.agreedCostPaise === null);
  return {
    cancelled,
    agreedPaise: f.agreedPaise,
    feesPaise: cancelled ? 0 : feesTotal(booking.fees),
    receivedPaise: f.receivedPaise,
    outstandingPaise: f.customerOutstandingPaise,
    advanceLeftPaise: cancelled ? 0 : Math.max(0, (booking.advanceRequiredPaise ?? 0) - towardsAdvance(f.receivedPaise, feesTotal(booking.fees))),
    vendorCostPaise: f.vendorCostPaise,
    vendorPaidPaise: f.vendorPaidPaise,
    commissionsPayablePaise: f.commissionsPayablePaise,
    commissionsReceivablePaise: f.commissionsReceivablePaise,
    expensesPaise: f.expensesPaise,
    priceReductionPaise: f.priceReductionPaise,
    refundedPaise: f.refundedPaise,
    grossMarginPaise: f.grossMarginPaise,
    leftPaise: f.netProfitPaise,
    leftBp: f.revenuePaise > 0 ? Math.round((f.netProfitPaise / f.revenuePaise) * 10_000) : null,
    costsMissing: !cancelled && (f.vendorsWithoutCost > 0 || noCostYet),
  };
}
