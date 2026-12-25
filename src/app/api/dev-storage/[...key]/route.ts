import { readFile } from "node:fs/promises";
import { type NextRequest, NextResponse } from "next/server";
import { currentAppEnv, getEnv } from "@/lib/env";
import { storageSigningSecret } from "@/lib/storage";
import { createLocalProvider, localFilePath, uploadScope, verifyLocalSignature } from "@/lib/storage/local";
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

/**
 * Takes the uploads Cloudinary takes in production. The signature names the file, its visibility and
 * the largest size, so nothing can be uploaded that the server did not just agree to.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/dev-storage/[...key]">) {
  const refuse = (status: number) => new NextResponse(null, { status });
  if (currentAppEnv() === "production") return refuse(404);
  const env = getEnv();
  const key = (await ctx.params).key.join("/");
  if (env.storage.provider !== "local" || !isValidStorageKey(key)) return refuse(404);
  // The form around the file is small; anything much larger than the largest allowed file (a video) is not read.
  if (Number(request.headers.get("content-length") ?? Infinity) > 102_000_000) return refuse(413);

  const form = await request.formData().catch(() => null);
  const field = (name: string) => String(form?.get(name) ?? "");
  const file = form?.get("file");
  const visibility = field("visibility");
  const max = Number(field("max"));
  if (!(file instanceof File) || (visibility !== "public" && visibility !== "private")) return refuse(400);
  const secret = storageSigningSecret(env.authSecret);
  if (!verifyLocalSignature(uploadScope(key, visibility, max), Number(field("exp")), field("sig"), secret)) {
    return refuse(403);
  }
  if (file.size > max) return refuse(413);
  try {
    const body = new Uint8Array(await file.arrayBuffer());
    await createLocalProvider({ secret }).put(body, { key, visibility, contentType: contentTypeForKey(key) });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return refuse(409);
    throw error;
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
