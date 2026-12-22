import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createLocalProvider, localFilePath, verifyLocalSignature } from "./local";
import { contentTypeForKey, isValidStorageKey } from "./types";

const roots: string[] = [];
afterAll(async () => {
  for (const r of roots) await rm(r, { recursive: true, force: true });
});

describe("storage keys", () => {
  it("accept generated keys and reject traversal or odd characters", () => {
    expect(isValidStorageKey("gallery/2026/9f2c1a.webp")).toBe(true);
    expect(isValidStorageKey("../etc/passwd")).toBe(false);
    expect(isValidStorageKey("gallery/../secret.pdf")).toBe(false);
    expect(isValidStorageKey("/absolute.png")).toBe(false);
    expect(isValidStorageKey("Gallery/Upper.png")).toBe(false);
    expect(isValidStorageKey("a b.png")).toBe(false);
    expect(contentTypeForKey("x/y.webp")).toBe("image/webp");
    expect(contentTypeForKey("x/y.unknown")).toBe("application/octet-stream");
  });
});

describe("local storage provider", () => {
  it("writes files under .local-storage and never overwrites", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "sd-storage-"));
    roots.push(root);
    const storage = createLocalProvider({ root, secret: "s" });
    const body = new TextEncoder().encode("hello");
    const saved = await storage.put(body, { key: "test/a.txt", contentType: "text/plain", visibility: "public" });
    expect(saved.bytes).toBe(5);
    expect(await readFile(localFilePath(root, "test/a.txt", "public"), "utf8")).toBe("hello");
    await expect(
      storage.put(body, { key: "test/a.txt", contentType: "text/plain", visibility: "public" }),
    ).rejects.toThrow();
    expect(storage.publicUrl("test/a.txt")).toBe("/api/dev-storage/test/a.txt");
    await storage.delete("test/a.txt", "public");
  });

  it("signs private links that expire", async () => {
    const storage = createLocalProvider({ root: tmpdir(), secret: "secret" });
    const url = new URL(await storage.signedUrl("docs/id.pdf", 60), "http://localhost");
    const exp = Number(url.searchParams.get("exp"));
    const sig = url.searchParams.get("sig")!;
    expect(verifyLocalSignature("docs/id.pdf", exp, sig, "secret")).toBe(true);
    expect(verifyLocalSignature("docs/other.pdf", exp, sig, "secret")).toBe(false);
    expect(verifyLocalSignature("docs/id.pdf", exp, sig, "wrong")).toBe(false);
    expect(verifyLocalSignature("docs/id.pdf", exp, sig, "secret", (exp + 1) * 1000)).toBe(false);
  });
});
