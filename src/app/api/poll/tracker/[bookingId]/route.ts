import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth/guards";
import { getTracker } from "@/modules/assignments/tracker-queries";
import { findCustomerIdByUser } from "@/modules/customers/queries";

/**
 * The event-day tracker asks this every 15 seconds while its tab is visible (§17.4). `stamp` is what
 * the page has already; when nothing has changed the answer is only the time. For the customer of the
 * booking; anyone else gets "not there".
 */
export async function GET(request: Request, ctx: RouteContext<"/api/poll/tracker/[bookingId]">) {
  const headers = { "Cache-Control": "no-store" };
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
  const customerId = actor.role === "customer" ? await findCustomerIdByUser(actor, actor.userId) : null;
  const { bookingId } = await ctx.params;
  const tracker = customerId ? await getTracker({ businessId: actor.businessId, customerId }, bookingId) : null;
  if (!tracker) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers });
  const known = new URL(request.url).searchParams.get("stamp") === tracker.stamp;
  return NextResponse.json({ now: Date.now(), tracker: known ? null : tracker }, { headers });
}
