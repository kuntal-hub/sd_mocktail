import type { Types } from "mongoose";
import type { DayAnswer } from "@/core/availability";
import { type LocalDate, toLocalDate } from "@/core/dates";
import type { TastingStatus } from "@/core/tastings";
import type { BookingStatus } from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { checkDate, dayWarnings } from "@/modules/bookings/availability";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { Settings } from "@/modules/business/model";
import { type Text2, text2 } from "@/modules/catalog/dto";
import { Customer } from "@/modules/customers/model";
import { MenuItem } from "@/modules/food/model";
import { Vendor } from "@/modules/vendors/model";
import { listPublicVendors, vendorsOnDay } from "@/modules/vendors/public";
import { TastingRequest, type TastingDoc } from "./model";

type Me = BusinessContext & { customerId: Types.ObjectId };
const OPEN: TastingStatus[] = ["requested", "proposed", "approved"];
/** Bookings a tasting can still belong to. */
const OVER: BookingStatus[] = ["DRAFT", "COMPLETED", "CANCELLED", "REFUND_PENDING", "REFUNDED"];
const LIVE = { status: { $nin: OVER } };

export interface TastingTermsNow {
  /** null: the owner has not set a usual charge, so nobody is told one */
  chargePaise: number | null;
  deducted: boolean;
}

export async function getTastingTerms(ctx: BusinessContext): Promise<TastingTermsNow> {
  await connectDb();
  const row = await Settings.findOne({ businessId: ctx.businessId }, { tasting: 1 }).lean();
  return { chargePaise: row?.tasting?.defaultChargePaise ?? null, deducted: row?.tasting?.deductFromFinalBill ?? false };
}

/** Caterers on the website; our own kitchen is always there. */
export async function findKitchens(ctx: BusinessContext): Promise<{ id: string; name: string }[]> {
  return (await listPublicVendors(ctx)).filter((v) => v.serviceKeys.includes("catering")).map(({ id, name }) => ({ id, name }));
}

export interface BookingChoice {
  id: string;
  number: string;
  event: Text2;
}
const toChoice = (b: BookingDoc): BookingChoice => ({ id: b._id.toHexString(), number: b.bookingNumber ?? b.enquiryNumber, event: text2(b.eventName) });

/** The customer's bookings a tasting can be for. */
export async function findTastingBookings(me: Me): Promise<BookingChoice[]> {
  await connectDb();
  return ((await scoped(Booking, me).find({ customerId: me.customerId, ...LIVE }).sort({ eventDate: 1, _id: 1 })) as BookingDoc[]).map(toChoice);
}

/**
 * What can be said about a day before anybody has agreed (TST-01): free, to be asked, or already
 * taken. It never says why, and it never stops the request.
 */
export async function tastingDayAnswer(ctx: BusinessContext, vendorId: string, date: LocalDate): Promise<"free" | "ask" | "taken" | "past"> {
  if (date <= toLocalDate()) return "past";
  if (!vendorId) {
    const day: DayAnswer = await checkDate(ctx, date);
    // Notice is for events; a tasting can be sooner.
    return day === "ask" ? "ask" : "free";
  }
  // Only a caterer who is on the website is answered for.
  if (!(await findKitchens(ctx)).some((k) => k.id === vendorId)) return "ask";
  const mark = (await vendorsOnDay(ctx, [vendorId], date)).get(vendorId);
  return mark === "free" || mark === "taken" ? mark : "ask";
}

interface TastingFacts {
  id: string;
  version: number;
  status: TastingStatus;
  date: LocalDate;
  time: string;
  proposed: { date: LocalDate; time: string } | null;
  participants: number;
  dishes: Text2[];
  note: string | null;
  chargePaise: number | null;
  deducted: boolean;
  /** what the owner wrote with the answer */
  answer: string | null;
  /** the payment, for its receipt */
  paymentId: string | null;
  booking: BookingChoice | null;
}

async function factsOf(ctx: BusinessContext, rows: TastingDoc[]): Promise<TastingFacts[]> {
  const [dishes, bookings] = await Promise.all([
    scoped(MenuItem, ctx, { includeArchived: true }).find({ _id: { $in: rows.flatMap((r) => r.menuItemIds) } }),
    scoped(Booking, ctx).find({ _id: { $in: rows.flatMap((r) => r.bookingId ?? []) } }),
  ]);
  return rows.map((r) => {
    const booking = bookings.find((b) => r.bookingId?.equals(b._id)) as BookingDoc | undefined;
    return {
      id: r._id.toHexString(),
      version: r.version,
      status: r.status,
      date: r.date,
      time: r.time,
      proposed: r.proposed ? { date: r.proposed.date, time: r.proposed.time } : null,
      participants: r.participants,
      dishes: r.menuItemIds.flatMap((id) => {
        const dish = dishes.find((d) => d._id.equals(id));
        return dish ? [text2({ en: dish.nameEn, bn: dish.nameBn })] : [];
      }),
      note: r.note ?? null,
      chargePaise: r.chargePaise ?? null,
      deducted: r.deducted,
      answer: r.decisionNote ?? null,
      paymentId: r.paymentId?.toHexString() ?? null,
      booking: booking ? toChoice(booking) : null,
    };
  });
}

/** For the customer: fields by hand, and a caterer only under the name on the website (SEC-03). */
export interface MyTasting extends TastingFacts {
  /** null: our own kitchen; "" : a caterer who is not on the website any more */
  kitchen: string | null;
}

export async function listMyTastings(me: Me): Promise<MyTasting[]> {
  await connectDb();
  const rows = (await scoped(TastingRequest, me).find({ customerId: me.customerId }).sort({ createdAt: -1, _id: -1 }).limit(30)) as TastingDoc[];
  if (rows.length === 0) return [];
  const [facts, kitchens] = await Promise.all([factsOf(me, rows), findKitchens(me)]);
  return facts.map((f, i) => {
    const vendorId = rows[i]!.vendorId?.toHexString();
    return { ...f, kitchen: vendorId ? (kitchens.find((k) => k.id === vendorId)?.name ?? "") : null };
  });
}

/** Owner only. */
export interface TastingRow extends TastingFacts {
  customer: { id: string; name: string; phone: string };
  vendor: { id: string; name: string; phone: string } | null;
  /** the charge the customer knows and agreed to */
  agreedChargePaise: number | null;
  /** what the owner should know about the day before they say yes */
  warnings: string[];
  /** this customer's bookings, to record the charge on */
  bookings: BookingChoice[];
}

export async function countNewTastings(owner: BusinessContext): Promise<number> {
  await connectDb();
  return scoped(TastingRequest, owner).countDocuments({ status: "requested" });
}

/** Everything that is still open, the next day first, and the latest that are over. */
export async function listTastings(owner: BusinessContext): Promise<{ open: TastingRow[]; past: TastingRow[] }> {
  await connectDb();
  const tastings = scoped(TastingRequest, owner);
  const [open, past] = (await Promise.all([
    tastings.find({ status: { $in: OPEN } }).sort({ date: 1, _id: 1 }).limit(200),
    tastings.find({ status: { $nin: OPEN } }).sort({ date: -1, _id: -1 }).limit(30),
  ])) as [TastingDoc[], TastingDoc[]];
  const rows = [...open, ...past];
  const [facts, people, vendors, bookings, warnings] = await Promise.all([
    factsOf(owner, rows),
    scoped(Customer, owner, { includeArchived: true }).find({ _id: { $in: rows.map((r) => r.customerId) } }),
    scoped(Vendor, owner, { includeArchived: true }).find({ _id: { $in: rows.flatMap((r) => r.vendorId ?? []) } }),
    scoped(Booking, owner).find({ customerId: { $in: rows.map((r) => r.customerId) }, ...LIVE }).sort({ eventDate: 1, _id: 1 }),
    Promise.all(rows.map((r) => (r.status === "requested" ? warningsFor(owner, r) : []))),
  ]);
  const full = rows.map((r, i): TastingRow => {
    const person = people.find((p) => p._id.equals(r.customerId));
    const vendor = vendors.find((v) => r.vendorId?.equals(v._id));
    return {
      ...facts[i]!,
      customer: { id: r.customerId.toHexString(), name: person?.name ?? "", phone: person?.phone ?? "" },
      vendor: vendor ? { id: vendor._id.toHexString(), name: vendor.businessName, phone: vendor.phone ?? "" } : null,
      agreedChargePaise: r.agreedChargePaise ?? null,
      warnings: warnings[i]!,
      bookings: (bookings as BookingDoc[]).filter((b) => b.customerId.equals(r.customerId)).map(toChoice),
    };
  });
  return { open: full.slice(0, open.length), past: full.slice(open.length) };
}

async function warningsFor(owner: BusinessContext, row: TastingDoc): Promise<string[]> {
  if (!row.vendorId) return dayWarnings(owner, row.date);
  const id = row.vendorId.toHexString();
  const mark = (await vendorsOnDay(owner, [id], row.date)).get(id);
  return mark === "taken" ? ["The caterer is taken on this day."] : [];
}