import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createCloudinaryProvider, splitKey } from "./cloudinary";

/** Everything that can be checked without a Cloudinary account: names, links and signatures. */
const storage = createCloudinaryProvider({ cloudName: "demo", apiKey: "123", apiSecret: "shh" });
const KEY = "vendor-document/ab12.pdf";

describe("cloudinary storage", () => {
  it("splits our key into Cloudinary's name and format", () => {
    expect(splitKey(KEY)).toEqual({ publicId: "vendor-document/ab12", format: "pdf" });
    for (const bad of ["no-extension", "folder.x/file", "../a.pdf"]) expect(() => splitKey(bad), bad).toThrow(RangeError);
  });

  it("signs every field the browser sends, so none can be changed", async () => {
    const { url, fields } = await storage.createUpload({
      key: KEY,
      contentType: "application/pdf",
      visibility: "private",
      maxBytes: 1,
    });
    expect(url).toBe("https://api.cloudinary.com/v1_1/demo/image/upload");
    const { signature, api_key, ...signed } = fields;
    expect(api_key).toBe("123");
    expect(signed).toMatchObject({
      public_id: "vendor-document/ab12",
      type: "authenticated",
      allowed_formats: "pdf",
      overwrite: "false",
    });
    // Cloudinary's documented rule: sorted name=value pairs joined with &, then the secret, SHA-1.
    const toSign = Object.keys(signed)
      .sort()
      .map((k) => `${k}=${signed[k]}`)
      .join("&");
    expect(signature).toBe(createHash("sha1").update(`${toSign}shh`).digest("hex"));
    expect(JSON.stringify(fields)).not.toContain("shh");
  });

  it("gives private files a link that expires and public files a plain one", async () => {
    const link = new URL(await storage.signedUrl(KEY, 60));
    expect(link.pathname).toBe("/v1_1/demo/image/download");
    expect(link.searchParams.get("type")).toBe("authenticated");
    const left = Number(link.searchParams.get("expires_at")) - Date.now() / 1000;
    expect(left).toBeGreaterThan(50);
    expect(left).toBeLessThanOrEqual(60);
    expect(link.href).not.toContain("shh");
    expect(storage.publicUrl("logo/ab.png")).toMatch(/^https:\/\/res\.cloudinary\.com\/demo\/image\/upload\/.*logo\/ab\.png/);
  });
});
