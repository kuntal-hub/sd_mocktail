import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Types } from "mongoose";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { BusinessContext } from "@/lib/db/scoped";
import { getStorage } from "@/lib/storage";
import { listPublicGallery } from "@/modules/gallery/queries";
import { GalleryItem } from "@/modules/gallery/model";
import { MediaAsset } from "@/modules/media/model";
import { withoutPersonalDetails } from "@/modules/media/videos";
import { type ImportReport, importAssets } from "../../scripts/import-assets";
import { runSeedSteps } from "../../scripts/lib/seed-steps";

const ctx: BusinessContext = { businessId: new Types.ObjectId() };
let root: string;
let first: ImportReport;

/** 60 × 40, red left half, stored lying down (orientation 6) with a GPS position, like a phone does. */
async function phonePhoto(tint: string): Promise<Buffer> {
  const left = await sharp({ create: { width: 30, height: 40, channels: 3, background: "#ff0000" } }).png().toBuffer();
  return sharp({ create: { width: 60, height: 40, channels: 3, background: tint } })
    .composite([{ input: left, left: 0, top: 0 }])
    .withMetadata({ orientation: 6 })
    .withExifMerge({
      IFD0: { Make: "TestPhone" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "22/1 34/1 21/1", GPSLongitudeRef: "E", GPSLongitude: "88/1 21/1 50/1" },
    })
    .jpeg()
    .toBuffer();
}

const box = (type: string, body: Buffer) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
const phoneVideo = Buffer.concat([
  box("ftyp", Buffer.from("isom\0\0\x02\0isomiso2mp41", "latin1")),
  box("moov", Buffer.concat([box("mvhd", Buffer.alloc(100, 1)), box("udta", box("\xa9xyz", Buffer.from("\0\x12\x15\xc7+22.5726+088.3639/", "latin1")))])),
  box("mdat", Buffer.alloc(64, 7)),
]);

async function put(file: string, body: string | Uint8Array) {
  await mkdir(path.dirname(path.join(root, file)), { recursive: true });
  await writeFile(path.join(root, file), body);
}

beforeAll(async () => {
  await Promise.all([GalleryItem.init(), MediaAsset.init()]);
  await runSeedSteps(ctx);
  root = await mkdtemp(path.join(tmpdir(), "sdm-assets-"));
  await put("README.md", "words");
  await put("event-photos/wedding/2026-02-roy/IMG_1.jpg", await phonePhoto("#0000ff"));
  await put(
    "event-photos/wedding/2026-02-roy/info.json",
    JSON.stringify({ title: { en: "Roy family wedding", bn: "রায় পরিবারের বিয়ে" }, date: "2026-02-14", guestCount: 350, services: ["catering", "fireworks"], theme: "Royal", budgetRange: "3-5 lakh", consent: true }),
  );
  await put("decoration/stage.png", await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#123D32" } }).png().toBuffer());
  await put("videos/clip.mp4", phoneVideo);
  await put("food/notes.txt", "not a photo at all");
  await put("food/broken.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
  await put("food/phone.heic", Buffer.concat([Buffer.from("\0\0\0\x18ftypheic", "latin1"), Buffer.alloc(40)]));
  await put("team/person.jpg", await phonePhoto("#00ff00"));
  first = await importAssets(ctx, root);
}, 60_000);

afterAll(async () => {
  for (const asset of await MediaAsset.find().lean()) {
    for (const key of asset.variants.length > 0 ? asset.variants.map((v) => v.key) : [asset.key]) await getStorage().delete(key, asset.visibility);
  }
  await rm(root, { recursive: true, force: true });
});

const item = (sourcePath: string) => GalleryItem.findOne({ sourcePath }).lean();

describe("pnpm assets:import (§6, D-064)", () => {
  it("adds photos and videos, and explains everything it did not add", () => {
    expect(first.failed.map((f) => f.why).join(" | ")).not.toMatch(/undefined|validation|Cast/);
    expect(first.added).toEqual(["decoration/stage.png", "event-photos/wedding/2026-02-roy/IMG_1.jpg", "videos/clip.mp4"]);
    expect(first.skipped).toEqual([]);
    expect(first.failed.map((f) => f.file)).toEqual(["food/broken.jpg", "food/notes.txt", "food/phone.heic"]);
    expect(first.failed.find((f) => f.file.endsWith(".heic"))?.why).toMatch(/needs converting/);
    expect(first.notes.join()).toMatch(/fireworks/);
    expect(first.notes.join()).toMatch(/team\//);
  });

  it("removes the place and the camera from every copy, and turns the photo upright", async () => {
    const original = await sharp(await phonePhoto("#0000ff")).metadata();
    expect(original.exif, "the test photo really has personal details").toBeDefined();
    expect(original.orientation).toBe(6);
    const asset = await MediaAsset.findById((await item("event-photos/wedding/2026-02-roy/IMG_1.jpg"))!.mediaAssetId).lean();
    expect(asset!.variants.length).toBeGreaterThanOrEqual(2);
    for (const variant of asset!.variants) {
      const body = Buffer.from((await getStorage().read(variant.key, "public"))!);
      const meta = await sharp(body).metadata();
      expect([meta.exif, meta.xmp, meta.iptc], variant.key).toEqual([undefined, undefined, undefined]);
      for (const trace of ["Exif", "GPS", "TestPhone"]) expect(body.includes(trace), `${trace} in ${variant.key}`).toBe(false);
      expect([meta.width, meta.height]).toEqual([40, 60]);
    }
    // Lying on its side with orientation 6, the red left half must end up on top.
    const webp = asset!.variants.find((v) => v.contentType === "image/webp")!;
    const { data } = await sharp(Buffer.from((await getStorage().read(webp.key, "public"))!)).extract({ left: 20, top: 8, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]!).toBeGreaterThan(200);
    expect(data[2]!).toBeLessThan(80);
  });

  it("removes the place from videos and leaves the rest untouched", async () => {
    const asset = await MediaAsset.findById((await item("videos/clip.mp4"))!.mediaAssetId).lean();
    const stored = Buffer.from((await getStorage().read(asset!.key, "public"))!);
    expect(phoneVideo.includes("+22.5726")).toBe(true);
    expect(stored.includes("+22.5726")).toBe(false);
    expect(stored.length).toBe(phoneVideo.length);
    expect(stored.subarray(-72).equals(phoneVideo.subarray(-72))).toBe(true);
    expect(Buffer.from(withoutPersonalDetails(new Uint8Array(stored))).equals(stored)).toBe(true);
  });

  it("makes several sizes, never larger than the original, and a blurred stand-in", async () => {
    const asset = await MediaAsset.findById((await item("decoration/stage.png"))!.mediaAssetId).lean();
    expect(asset!.variants.filter((v) => v.contentType === "image/avif").map((v) => v.width)).toEqual([480, 960, 1600]);
    expect(asset).toMatchObject({ width: 1600, height: 800, blurDataUrl: expect.stringMatching(/^data:image\/webp/) as string });
  });

  it("tags items from the folder and info.json, and publishes nothing", async () => {
    const wedding = await item("event-photos/wedding/2026-02-roy/IMG_1.jpg");
    expect(wedding).toMatchObject({ status: "unpublished", source: "import", title: { en: "Roy family wedding" }, eventDate: "2026-02-14", guestRange: "250-500", budgetRange: "3-5l", consent: true });
    expect(wedding!.eventTypeId).toBeTruthy();
    expect(wedding!.categoryIds).toHaveLength(1);
    expect(wedding!.themeId).toBeTruthy();
    expect(await listPublicGallery(ctx)).toEqual([]);
  });

  it("skips what is there already, also under another name", async () => {
    await put("hero/renamed.png", await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#123D32" } }).png().toBuffer());
    const again = await importAssets(ctx, root);
    expect(again.added).toEqual([]);
    expect(again.skipped).toHaveLength(4);
    expect(await GalleryItem.countDocuments()).toBe(3);
  });
});
