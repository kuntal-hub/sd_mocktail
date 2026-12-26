import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Types } from "mongoose";
import sharp from "sharp";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { StorageProvider } from "@/lib/storage";
import { MediaAsset } from "@/modules/media/model";
import { startUpload } from "@/modules/media/service";
import { Package } from "@/modules/packages/model";
import { getPublicPackage } from "@/modules/packages/queries";
import { addPackageImage, makeMainPackageImage, removePackageImage } from "@/modules/packages/service";
import { formSections, offerPackage, plainDishes, setTestRates } from "../setup/packages";
import { setupCatalogue, type TestOwner } from "../setup/pricing";

const state = vi.hoisted(() => ({ storage: null as unknown }));
vi.mock("@/lib/email", async () => (await import("../setup/outbox")).emailMock);
vi.mock("@/lib/storage", async (original) => ({ ...(await original<object>()), getStorage: () => state.storage }));

let owner: TestOwner;
let root: string;
let storage: StorageProvider;
beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "sd-package-"));
  const { createLocalProvider } = await import("@/lib/storage/local");
  storage = createLocalProvider({ root, secret: "s" });
  state.storage = storage;
  owner = await setupCatalogue();
  await setTestRates(owner);
});
afterAll(async () => rm(root, { recursive: true, force: true }));

/** Uploads a photo as a phone makes it, with the place where it was taken. */
async function upload() {
  const body = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#123D32" } })
    .withExifMerge({
      IFD0: { Make: "TestPhone" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "22/1 34/1 21/1", GPSLongitudeRef: "E", GPSLongitude: "88/1 21/1 50/1" },
    })
    .jpeg()
    .toBuffer();
  expect(body.includes("TestPhone"), "the test photo carries details").toBe(true);
  const media = { ...owner, ownerKind: "business" as const, ownerId: owner.businessId };
  const { assetId } = await startUpload(media, { purpose: "package", name: "a.jpg", type: "image/jpeg", size: body.length });
  const asset = (await MediaAsset.findById(assetId).lean())!;
  expect(asset.visibility, "the original can carry a place").toBe("private");
  await storage.put(body, { key: asset.key, contentType: "image/jpeg", visibility: "private" });
  return { id: new Types.ObjectId(assetId), key: asset.key };
}

it("package photos go public without the place they were taken, and the original is deleted (D-128)", async () => {
  const id = await offerPackage(owner, { sections: formSections(await plainDishes(owner, 3)) });
  const uploads = [await upload(), await upload()];
  for (const u of uploads) await addPackageImage(owner, id, u.id);

  const { imageAssetIds, slug } = (await Package.findById(id).lean())!;
  expect(imageAssetIds).toHaveLength(2);
  expect(imageAssetIds.map(String)).not.toContain(String(uploads[0]!.id));
  for (const [i, pictureId] of imageAssetIds.entries()) {
    const picture = (await MediaAsset.findById(pictureId).lean())!;
    expect(picture).toMatchObject({ visibility: "public", status: "ready", purpose: "package" });
    expect(picture.variants.length).toBeGreaterThan(0);
    for (const { key } of picture.variants) {
      const body = Buffer.from((await storage.read(key, "public"))!);
      for (const trace of ["Exif", "GPS", "TestPhone"]) expect(body.includes(trace), `${trace} in ${key}`).toBe(false);
    }
    expect(await storage.inspect(uploads[i]!.key, "private")).toBeNull();
    expect(await MediaAsset.exists({ _id: uploads[i]!.id })).toBeNull();
  }

  const second = (await MediaAsset.findById(imageAssetIds[1]).lean())!;
  await makeMainPackageImage(owner, id, second._id);
  expect((await getPublicPackage(owner, slug))!.images[0]).toMatchObject({ src: expect.stringContaining(second.key) });
  await removePackageImage(owner, id, second._id);
  for (const { key } of second.variants) expect(await storage.inspect(key, "public")).toBeNull();
});
