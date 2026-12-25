import type { Types } from "mongoose";
import type { BookingStatus } from "@/core/workflow";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Booking } from "./model";

/** Where each enquiry's booking case stands now. */
export async function findCaseStatuses(ctx: BusinessContext, enquiryIds: Types.ObjectId[]): Promise<Map<string, BookingStatus>> {
  if (enquiryIds.length === 0) return new Map();
  await connectDb();
  const rows = await scoped(Booking, ctx).find({ enquiryId: { $in: enquiryIds } });
  return new Map(rows.map((r) => [r.enquiryId.toHexString(), r.status]));
}
