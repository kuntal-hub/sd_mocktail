import { Types } from "mongoose";
import { objectIdString } from "@/core/validation";
import type { CateringType, ComponentKey } from "@/core/pricing";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { Booking } from "@/modules/bookings/model";
import type { Text2 } from "@/modules/catalog/dto";
import { Enquiry } from "./model";
import { getRequestedPlan } from "./queries";

/** What the customer asked for, as they sent it (CUS-06). Fields by hand: no ids, no prices, no budget. */
export interface MyRequest {
  /** the number they were given when they sent it */
  number: string;
  catering: { type: CateringType; menu: { title: Text2; places: Text2[][] }[]; components: ComponentKey[] } | null;
  services: { name: Text2; variant: Text2 | null; qty: number | null }[];
}

/** Only for the customer the booking belongs to; null for a quick quote, which has no plan. */
export async function getMyRequest(customer: BusinessContext & { customerId: Types.ObjectId }, bookingId: string): Promise<MyRequest | null> {
  if (!objectIdString.safeParse(bookingId).success) return null;
  await connectDb();
  const booking = await scoped(Booking, customer).findOne({ _id: new Types.ObjectId(bookingId), customerId: customer.customerId });
  const plan = booking && (await getRequestedPlan(customer, booking.enquiryId));
  const enquiry = plan && (await scoped(Enquiry, customer).findById(booking.enquiryId));
  if (!plan || !enquiry) return null;
  const { catering, services } = plan;
  return {
    number: enquiry.enquiryNumber,
    catering: catering && {
      type: catering.type,
      menu: catering.menu.map((s) => ({ title: s.title, places: s.places })),
      components: catering.components.map((c) => c.key),
    },
    services: services.map((s) => ({ name: s.name, variant: s.variant, qty: s.qty })),
  };
}