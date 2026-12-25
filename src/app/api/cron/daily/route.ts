import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { runDailyJob } from "@/modules/bookings/daily";
import { getBusinessContext } from "@/modules/business/queries";

/**
 * The daily job. Whoever calls it once a day sends "Authorization: Bearer <CRON_SECRET>". POST is the
 * documented way; GET is there because some schedulers, such as the one behind vercel.json, can only
 * send GET. Without the secret it answers 401, also when none is set up.
 */
async function run(request: Request): Promise<NextResponse> {
  const { cronSecret } = getEnv();
  const headers = { "Cache-Control": "no-store" };
  if (!cronSecret || !same(request.headers.get("authorization") ?? "", `Bearer ${cronSecret}`)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });
  }
  const report = await runDailyJob(await getBusinessContext());
  return NextResponse.json(report, { status: report.failed.length > 0 ? 500 : 200, headers });
}

function same(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export { run as GET, run as POST };
