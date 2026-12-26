import "server-only";
import { type BusinessContext } from "@/lib/db/scoped";
import { getBusinessContext } from "@/modules/business/queries";
import { type CustomerActor, getActor, requireCustomer } from "./guards";

/** Who opened a page that needs no account: a guest, a customer, or someone who cannot save plans. */
export async function getViewer(): Promise<{ ctx: BusinessContext; viewer: "guest" | "customer" | "other"; customer: CustomerActor | null }> {
  const actor = await getActor();
  if (!actor) return { ctx: await getBusinessContext(), viewer: "guest", customer: null };
  if (actor.role !== "customer") return { ctx: actor, viewer: "other", customer: null };
  const customer = await requireCustomer();
  return { ctx: customer, viewer: "customer", customer };
}
