/**
 * pnpm exec tsx scripts/sample-pictures.ts <folder>     writes the pictures to look at them
 *
 * `pnpm seed --demo` and the browser-test server call addSamplePictures(): labelled drawings in the
 * gallery until the client's photos arrive (D-091). They are marked isDemo and refused in production.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { loadFont, outlineText } from "./brand/outline-text";
import { SAMPLE_SCENES, type SampleScene, sceneSvg } from "./lib/sample-scenes";
import type { BusinessContext } from "../src/lib/db/scoped";

const FONT = path.join("scripts", "brand", "fonts", "TiroBangla-Regular.ttf");

/** The label is part of the picture, so it cannot be lost when the file is used elsewhere. */
async function labelSvg(scene: SampleScene): Promise<string> {
  const font = await loadFont(FONT);
  const en = outlineText(font, "Sample picture", 20);
  const bn = outlineText(font, "নমুনা ছবি", 20, { language: "bn" });
  const pad = 16;
  const gap = 16;
  const width = en.width + bn.width + gap + pad * 2;
  // Bottom centre: it survives cropping, and the website's own readable label covers it.
  const x = Math.round((scene.width - width) / 2);
  const y = scene.height - 70;
  return `<g transform="translate(${x} ${y})"><rect width="${width}" height="36" rx="18" fill="#FAF8F2"/><g fill="#123D32"><path transform="translate(${pad} 25)" d="${en.d}"/><path transform="translate(${pad + en.width + gap} 25)" d="${bn.d}"/></g></g>`;
}

export async function drawScene(scene: SampleScene): Promise<Buffer> {
  return sharp(Buffer.from(sceneSvg(scene, await labelSvg(scene)))).jpeg({ quality: 90 }).toBuffer();
}

/** Adds the pictures that are not there yet. Returns how many. */
export async function addSamplePictures(ctx: BusinessContext): Promise<number> {
  const { assertDemoAllowed } = await import("../src/lib/demo-guard");
  const { getEnv } = await import("../src/lib/env");
  assertDemoAllowed(getEnv().appEnv);
  const { createGalleryItem, tagsFromSlugs } = await import("../src/modules/gallery/service");
  const { findImportedHashes } = await import("../src/modules/gallery/queries");
  const { storePicture } = await import("../src/modules/media/service");
  const hashOf = (scene: SampleScene) => `sample:${scene.slug}`;
  const have = await findImportedHashes(ctx, SAMPLE_SCENES.map(hashOf));
  let added = 0;
  // Last first: each new item goes to the front, so the list ends in the order written above.
  for (const scene of [...SAMPLE_SCENES].reverse()) {
    if (have.has(hashOf(scene))) continue;
    const asset = await storePicture(
      { ...ctx, userId: null, ownerKind: "business", ownerId: ctx.businessId },
      await drawScene(scene),
      { name: `${scene.slug}.jpg`, isDemo: true },
    );
    await createGalleryItem(
      { ...ctx, userId: null },
      {
        kind: "image",
        source: "sample",
        isDemo: true,
        mediaAssetId: asset._id,
        contentHash: hashOf(scene),
        sourcePath: `${scene.slug}.jpg`,
        title: scene.title,
        featured: scene.featured ?? false,
        status: "published",
        publishedAt: new Date(),
        ...(await tagsFromSlugs(ctx, scene)),
      },
    );
    added++;
  }
  return added;
}

async function main(): Promise<void> {
  const out = process.argv[2];
  if (!out) throw new Error("Give a folder to write the pictures to");
  await mkdir(out, { recursive: true });
  for (const scene of SAMPLE_SCENES) await sharp(await drawScene(scene)).toFile(path.join(out, `${scene.slug}.jpg`));
  console.log(`Wrote ${SAMPLE_SCENES.length} pictures to ${out}`);
}

if (process.argv[1]?.endsWith("sample-pictures.ts")) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
