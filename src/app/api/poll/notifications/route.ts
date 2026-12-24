import { NextResponse } from "next/server";
import { getActor } from "@/lib/auth/guards";
import { unreadCount } from "@/modules/notifications/queries";

/**
 * The bell asks this every 30 seconds while its tab is visible (§17.4). One indexed count, nothing
 * else: `since` is not needed, because the whole answer is a single number.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
  return NextResponse.json({ unread: await unreadCount(actor) }, { headers });
}
