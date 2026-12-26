import { compareLocalDates, formatDate, type LocalDate } from "@/core/dates";
import { notFound } from "@/core/errors";
import { formatINR } from "@/core/money";
import { connectDb } from "@/lib/db/mongoose";
import { type BusinessContext, scoped } from "@/lib/db/scoped";
import { getEnv } from "@/lib/env";
import { getTranslator } from "@/lib/i18n/translator";
import { caseNumber, eventIn } from "@/modules/bookings/notices";
import { Booking, type BookingDoc } from "@/modules/bookings/model";
import { brandName, getBrand, getUpi } from "@/modules/business/queries";
import { whatsappLink } from "@/modules/business/site";

export interface ReminderText {
  message: string;
  /** null for a customer without a phone number: then the text can only be copied */
  href: string | null;
}

/** The words the owner can send a customer who still has to pay, in the customer's language (§17.3). */
export async function paymentReminderText(
  owner: BusinessContext,
  about: {
    bookingId: string;
    customer: { name: string; phone: string; registered: boolean };
    /** the advance is asked for first; the rest of the price later */
    asks: "advance" | "balance";
    amountPaise: number;
    dueOn: LocalDate | null;
    today: LocalDate;
  },
): Promise<ReminderText & { locale: "en" | "bn" }> {
  await connectDb();
  const booking = (await scoped(Booking, owner).findById(about.bookingId)) as BookingDoc | null;
  if (!booking) throw notFound();
  const { locale } = booking;
  const { customer, dueOn } = about;
  const [t, upi, brand] = await Promise.all([getTranslator(locale, "payment"), getUpi(owner), getBrand(owner)]);
  const lines = [
    t(`whatsapp.${about.asks}`, { name: customer.name, event: eventIn(booking, locale), number: caseNumber(booking), amount: formatINR(about.amountPaise) }),
    about.asks === "balance" && dueOn && compareLocalDates(dueOn, about.today) >= 0 ? t("whatsapp.by", { date: formatDate(dueOn, locale, "long") }) : "",
    upi ? t("whatsapp.upi", { id: upi.id }) : "",
    // Guests have no login, so the link would lead them nowhere.
    customer.registered ? t("whatsapp.link", { url: `${getEnv().appUrl}/${locale}/account/bookings/${about.bookingId}/payments` }) : "",
    t("whatsapp.thanks", { business: brandName(brand, locale) }),
  ];
  const message = lines.filter(Boolean).join("\n");
  return { locale, message, href: customer.phone ? whatsappLink(customer.phone, message) : null };
}
