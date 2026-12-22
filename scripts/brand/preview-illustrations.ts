/**
 * pnpm exec tsx scripts/brand/preview-illustrations.ts <out.png>
 * Renders the event-type illustrations on ivory and forest for design review.
 */
import sharp from "sharp";
import { EVENT_TYPE_ILLUSTRATIONS, EVENT_TYPE_KEYS } from "../../src/components/brand/illustrations/event-types";

async function main(): Promise<void> {
  const out = process.argv[2];
  if (!out) throw new Error("Give an output file");
  const cellW = 220;
  const cellH = 170;
  let body = "";
  (
    [
      ["#FAF8F2", "#123D32", "#7A5C1E"],
      ["#123D32", "#FAF8F2", "#D6B36A"],
    ] as const
  ).forEach(([bg, ink, accent], row) => {
    body += `<rect x="0" y="${row * cellH}" width="${cellW * 6}" height="${cellH}" fill="${bg}"/>`;
    EVENT_TYPE_KEYS.forEach((key, i) => {
      const art = EVENT_TYPE_ILLUSTRATIONS[key];
      const dots = (art.accent.match(/M[\d.\s-]+l0 0/g) ?? []).join("");
      const s = 1.25;
      body += `<g transform="translate(${i * cellW + 10} ${row * cellH + 10}) scale(${s})"><path d="${art.ink}" fill="none" stroke="${ink}" stroke-width="${1.5 / s}" stroke-linecap="round" stroke-linejoin="round"/><path d="${art.accent}" fill="none" stroke="${accent}" stroke-width="${1.5 / s}" stroke-linecap="round" stroke-linejoin="round"/><path d="${dots}" fill="none" stroke="${accent}" stroke-width="${3.5 / s}" stroke-linecap="round"/></g>`;
    });
  });
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cellW * 6}" height="${cellH * 2}">${body}</svg>`))
    .png()
    .toFile(out);
  console.log(`Wrote ${out}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
