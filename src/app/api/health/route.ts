import { NextResponse } from "next/server";
import { connection } from "next/server";
import { connectDb, mongoose } from "@/lib/db/mongoose";

/**
 * Health check for hosts and uptime monitors: is the app running and can it reach the database?
 * Returns no configuration, versions or personal data.
 */
export async function GET() {
  await connection(); // always evaluated per request, never cached
  const started = Date.now();
  try {
    await connectDb();
    await mongoose.connection.db?.admin().ping();
    return NextResponse.json(
      { status: "ok", database: "ok", ms: Date.now() - started },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", database: "unreachable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
