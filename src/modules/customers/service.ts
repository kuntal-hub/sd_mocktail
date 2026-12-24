import type { Types } from "mongoose";
import type { BusinessContext } from "@/lib/db/scoped";
import { digitsOnly, searchKey } from "@/lib/sanitize";
import { Customer } from "./model";

export interface RegisteredCustomer {
  userId: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  locale: "en" | "bn";
}

/**
 * Gives a newly registered person their customer profile. If the owner (or a quick quote) already
 * made one with this email, that profile is linked instead, so its history stays together. Only the
 * email counts, because it has just been proven by a code; the phone has not (D-012).
 * Call inside withTransaction() with the user creation.
 */
export async function createOrLinkCustomer(
  ctx: BusinessContext,
  person: RegisteredCustomer,
): Promise<{ customerId: Types.ObjectId; linked: boolean; blockedAt: Date | null }> {
  const contact = {
    userId: person.userId,
    name: person.name,
    nameLower: searchKey(person.name),
    phone: person.phone,
    phoneDigits: digitsOnly(person.phone),
    locale: person.locale,
  };
  const linked = await Customer.findOneAndUpdate(
    {
      businessId: ctx.businessId,
      email: person.email,
      userId: null,
      archivedAt: null,
      anonymizedAt: null,
    },
    { $set: contact, $inc: { version: 1 } },
    { returnDocument: "after", sort: { createdAt: 1 }, runValidators: true },
  ).lean();
  if (linked) return { customerId: linked._id, linked: true, blockedAt: linked.blockedAt ?? null };

  const [created] = await Customer.create([
    { businessId: ctx.businessId, createdBy: person.userId, ...contact, email: person.email, source: "self" },
  ]);
  if (!created) throw new Error("customer was not created");
  return { customerId: created._id, linked: false, blockedAt: null };
}
