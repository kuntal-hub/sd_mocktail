import { readFile } from "node:fs/promises";
import { type NextRequest, NextResponse } from "next/server";
import { currentAppEnv, getEnv } from "@/lib/env";
import { storageSigningSecret } from "@/lib/storage";
import { localFilePath, verifyLocalSignature } from "@/lib/storage/local";
import { contentTypeForKey, isValidStorageKey } from "@/lib/storage/types";

/**
 * Serves files saved by the local storage provider in development and tests.
 * Always 404 when APP_ENV=production. Private files need a valid, unexpired signature.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/dev-storage/[...key]">) {
  if (currentAppEnv() === "production") return new NextResponse(null, { status: 404 });
  const { key: parts } = await ctx.params;
  const key = parts.join("/");
  if (!isValidStorageKey(key)) return new NextResponse(null, { status: 404 });

  const env = getEnv();
  if (env.storage.provider !== "local") return new NextResponse(null, { status: 404 });

  const exp = request.nextUrl.searchParams.get("exp");
  const sig = request.nextUrl.searchParams.get("sig");
  const visibility = exp && sig ? "private" : "public";
  if (
    visibility === "private" &&
    !verifyLocalSignature(key, Number(exp), sig!, storageSigningSecret(env.authSecret))
  ) {
    return new NextResponse(null, { status: 404 });
  }

  try {
    const body = await readFile(localFilePath(process.cwd(), key, visibility));
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": contentTypeForKey(key),
        "Cache-Control": visibility === "private" ? "private, no-store" : "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
