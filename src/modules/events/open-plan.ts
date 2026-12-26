import "server-only";
import { notFound, redirect } from "next/navigation";
import type { CustomerContext } from "@/modules/menus/queries";
import { findSentPlan } from "./queries";

/** A draft to open. The address of a plan that was sent leads to its booking; anything else does not exist (SEC-02). */
export async function openPlanOrGo<T>(
  customer: CustomerContext,
  id: string,
  locale: string,
  find: (customer: CustomerContext, id: string) => Promise<T | null>,
): Promise<T> {
  const found = await find(customer, id);
  if (found) return found;
  const bookingId = await findSentPlan(customer, id);
  if (bookingId) redirect(`/${locale === "bn" ? "bn" : "en"}/account/bookings/${bookingId}`);
  notFound();
}
