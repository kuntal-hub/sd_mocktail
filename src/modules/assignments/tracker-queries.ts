import { Types } from "mongoose";
import { toLocalDate } from "@/core/dates";
import type { BookingStatus } from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { Vendor } from "@/modules/vendors/model";
import { stepsFor, TRACKER_STEP_LABELS, type TrackerStep, workKey } from "./constants";
import { TrackerUpdate, type TrackerUpdateDoc, VendorAssignment, type VendorAssignmentDoc } from "./model";

/** From the confirmation to the end there is a day to follow. */
const TRACKED: ReadonlySet<BookingStatus> = new Set(["CONFIRMED", "VENDOR_ASSIGNED", "PREPARATION", "IN_PROGRESS", "COMPLETED"]);

/** What still counts: nothing the owner has corrected, and nothing they took back (TRK-03). */
export function standing<T extends Pick<TrackerUpdateDoc, "_id" | "correctsId" | "withdrawn">>(rows: readonly T[]): T[] {
  const corrected = new Set(rows.map((r) => r.correctsId?.toHexString()));
  return rows.filter((r) => !r.withdrawn && !corrected.has(r._id.toHexString()));
}

/** The steps that make sense for what is booked, in the order of the day (TRK-01). The end is the end of the whole event. */
export const stepsOfEvent = (booking: Pick<BookingDoc, "services">): TrackerStep[] =>
  stepsFor(booking.services.map((s) => workKey(s.key))).filter((s) => s !== "progress_note");

export interface Tracker {
  state: "before" | "live" | "over";
  /** `at` is null until it has happened */
  steps: { step: TrackerStep; at: string | null }[];
  /** photos the owner added for the customer; what vendors send stays with the owner */
  photos: { src: string; at: string }[];
  /** when the last news was entered */
  updatedAt: string | null;
  /** changes with every change, so that asking again costs almost nothing */
  stamp: string;
}

/** The day is worth following: it is today, or the event has started. */
export const isEventDay = (b: Pick<BookingDoc, "status" | "eventDate">, now = new Date()): boolean =>
  b.status === "IN_PROGRESS" || (TRACKED.has(b.status) && b.status !== "COMPLETED" && b.eventDate === toLocalDate(now));

/** For the customer of the booking only; null for everyone else (TRK-01, TRK-04). No name, no note. */
export async function getTracker(customer: BusinessContext & { customerId: Types.ObjectId }, bookingId: string, now = new Date()): Promise<Tracker | null> {
  if (!/^[a-f0-9]{24}$/.test(bookingId)) return null;
  await connectDb();
  const booking = (await scoped(Booking, customer).findOne({ _id: new Types.ObjectId(bookingId), customerId: customer.customerId })) as BookingDoc | null;
  if (!booking || !TRACKED.has(booking.status)) return null;
  const rows = (await scoped(TrackerUpdate, customer).find({ bookingId: booking._id }).sort({ at: 1, _id: 1 })) as TrackerUpdateDoc[];
  // Notes of a vendor, and the end of one vendor's work, are not news for the customer.
  const news = rows.filter((r) => (r.step !== "progress_note" || (r.actorRole === "owner" && r.photoAssetId)) && r.step !== "event_completed");
  const counts = standing(rows).filter((r) => news.includes(r));
  const steps: Tracker["steps"] = stepsOfEvent(booking).map((step) => ({ step, at: counts.find((r) => r.step === step)?.at.toISOString() ?? null }));
  steps.push({ step: "event_completed", at: booking.completedAt?.toISOString() ?? null });
  const last = Math.max(0, booking.completedAt?.getTime() ?? 0, ...news.map((r) => r.createdAt.getTime()));
  const state = booking.status === "COMPLETED" ? "over" : isEventDay(booking, now) || counts.length > 0 ? "live" : "before";
  return {
    state,
    steps,
    photos: counts.filter((r) => r.actorRole === "owner" && r.photoAssetId).map((r) => ({ src: `/api/photos/${r.photoAssetId!.toHexString()}`, at: r.at.toISOString() })),
    updatedAt: last ? new Date(last).toISOString() : null,
    stamp: `${last}-${state}-${steps.map((s) => (s.at ? 1 : 0)).join("")}`,
  };
}

/** Whether this is a photo the owner added to the day of one of this customer's events, and has not taken back. */
export async function isOwnEventPhoto(customer: BusinessContext & { customerId: Types.ObjectId }, assetId: Types.ObjectId): Promise<boolean> {
  await connectDb();
  const row = (await scoped(TrackerUpdate, customer).findOne({ photoAssetId: assetId, actorRole: "owner" })) as TrackerUpdateDoc | null;
  if (!row || !(await scoped(Booking, customer).exists({ _id: row.bookingId, customerId: customer.customerId }))) return false;
  const rows = (await scoped(TrackerUpdate, customer).find({ bookingId: row.bookingId })) as TrackerUpdateDoc[];
  return standing(rows).some((r) => r.actorRole === "owner" && r.photoAssetId?.equals(assetId));
}

// --- The owner ---

export interface DayUpdate {
  id: string;
  what: string;
  who: string;
  note: string;
  photo: string | null;
  at: string;
  /** HH:MM, to correct it from */
  time: string;
  /** null while it counts */
  replaced: { how: "taken back" | "time corrected"; reason: string } | null;
  /** this row is itself the corrected one */
  correction: string | null;
}

export interface EventDay {
  updates: DayUpdate[];
  /** steps nobody has reported yet */
  open: { value: TrackerStep; label: string }[];
  canReport: boolean;
}

/** Everything reported for one booking, corrections included, for the owner (TRK-02, TRK-03). */
export async function getEventDay(owner: BusinessContext, bookingId: string): Promise<EventDay> {
  await connectDb();
  const id = new Types.ObjectId(bookingId);
  const booking = (await scoped(Booking, owner).findById(id)) as BookingDoc;
  const [rows, work] = await Promise.all([
    scoped(TrackerUpdate, owner).find({ bookingId: id }).sort({ at: 1, _id: 1 }) as Promise<TrackerUpdateDoc[]>,
    scoped(VendorAssignment, owner).find({ bookingId: id }) as Promise<VendorAssignmentDoc[]>,
  ]);
  const vendors = await scoped(Vendor, owner, { includeArchived: true }).find({ _id: { $in: work.map((w) => w.vendorId) } });
  const nameOf = (assignmentId: Types.ObjectId | null | undefined) => {
    const job = work.find((w) => assignmentId && w._id.equals(assignmentId));
    return vendors.find((v) => job && v._id.equals(job.vendorId))?.businessName ?? "Vendor";
  };
  const reported = new Set(standing(rows).map((r) => r.step));
  return {
    updates: rows
      .filter((r) => !r.withdrawn)
      .map((r) => {
        const by = rows.find((x) => x.correctsId?.equals(r._id));
        return {
          id: r._id.toHexString(),
          what: TRACKER_STEP_LABELS[r.step],
          who: r.actorRole === "owner" ? "You" : nameOf(r.assignmentId),
          note: r.note,
          photo: r.photoAssetId ? `/api/photos/${r.photoAssetId.toHexString()}` : null,
          at: r.at.toISOString(),
          time: clock(r.at),
          replaced: by ? { how: by.withdrawn ? ("taken back" as const) : ("time corrected" as const), reason: by.correctionReason ?? "" } : null,
          correction: r.correctionReason ?? null,
        };
      }),
    open: stepsOfEvent(booking)
      .filter((step) => !reported.has(step))
      .map((value) => ({ value, label: TRACKER_STEP_LABELS[value] })),
    canReport: TRACKED.has(booking.status) && booking.status !== "COMPLETED",
  };
}

const clock = (at: Date): string => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }).format(at);
