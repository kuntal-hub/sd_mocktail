import type { Types } from "mongoose";
import { formatDate } from "@/core/dates";
import type { NotificationParams, NotificationType } from "@/core/notifications";
import type { BusinessContext } from "@/lib/db/scoped";
import type { Locale } from "@/lib/i18n/routing";
import { text2 } from "@/modules/catalog/dto";
import { findCustomerUser } from "@/modules/customers/queries";
import { notify } from "@/modules/notifications/service";
import type { BookingDoc } from "./model";

type About = Pick<BookingDoc, "_id" | "customerId" | "bookingNumber" | "enquiryNumber" | "eventName" | "eventDate">;
type Extra = NotificationParams | ((locale: Locale) => NotificationParams);

export const caseNumber = (b: Pick<BookingDoc, "bookingNumber" | "enquiryNumber">): string => b.bookingNumber ?? b.enquiryNumber;
export const eventIn = (b: Pick<BookingDoc, "eventName">, locale: Locale): string => text2(b.eventName)[locale] || (locale === "bn" ? "অনুষ্ঠান" : "event");
export const dayIn = (b: Pick<BookingDoc, "eventDate">, locale: Locale): string =>
  b.eventDate ? formatDate(b.eventDate, locale, "long") : locale === "bn" ? "তারিখ ঠিক হয়নি" : "date not fixed";

const words = (b: About, extra: Extra) => (locale: Locale): NotificationParams => ({
  number: caseNumber(b),
  event: eventIn(b, locale),
  date: dayIn(b, locale),
  ...(typeof extra === "function" ? extra(locale) : extra),
});

/** Tells the customer, if they have an account; a guest is reached by the owner. Call inside the transaction. */
export async function tellCustomer(ctx: BusinessContext, booking: About, type: NotificationType, extra: Extra = {}, path = ""): Promise<Types.ObjectId[]> {
  const userId = await findCustomerUser(ctx, booking.customerId);
  if (!userId) return [];
  return notify(ctx, type, { to: userId, params: words(booking, extra), link: `/account/bookings/${booking._id.toHexString()}${path}` });
}

export async function tellOwner(ctx: BusinessContext, booking: About, type: NotificationType, extra: Extra = {}): Promise<Types.ObjectId[]> {
  return notify(ctx, type, { to: "owner", params: words(booking, extra), link: `/admin/bookings/${booking._id.toHexString()}` });
}
