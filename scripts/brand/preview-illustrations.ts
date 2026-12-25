/**
 * pnpm exec tsx scripts/brand/preview-illustrations.ts <out.png>
 * Renders every illustration on ivory and forest for design review.
 */
import sharp from "sharp";
import { DISH_ILLUSTRATIONS } from "../../src/components/brand/illustrations/dishes";
import { EVENT_TYPE_ILLUSTRATIONS } from "../../src/components/brand/illustrations/event-types";
import { SERVICE_ILLUSTRATIONS } from "../../src/components/brand/illustrations/services";
import { THEME_ILLUSTRATIONS } from "../../src/components/brand/illustrations/themes";

const COLUMNS = 6;
const ALL = [EVENT_TYPE_ILLUSTRATIONS, SERVICE_ILLUSTRATIONS, THEME_ILLUSTRATIONS, DISH_ILLUSTRATIONS].flatMap((set) => Object.values(set));
const ROWS = Math.ceil(ALL.length / COLUMNS);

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
  ).forEach(([bg, ink, accent], surface) => {
    const top = surface * ROWS * cellH;
    body += `<rect x="0" y="${top}" width="${cellW * COLUMNS}" height="${cellH * ROWS}" fill="${bg}"/>`;
    ALL.forEach((art, i) => {
      const dots = (art.accent.match(/M[\d.\s-]+l0 0/g) ?? []).join("");
      const s = 1.25;
      const x = (i % COLUMNS) * cellW + 10;
      const y = top + Math.floor(i / COLUMNS) * cellH + 10;
      body += `<g transform="translate(${x} ${y}) scale(${s})"><path d="${art.ink}" fill="none" stroke="${ink}" stroke-width="${1.5 / s}" stroke-linecap="round" stroke-linejoin="round"/><path d="${art.accent}" fill="none" stroke="${accent}" stroke-width="${1.5 / s}" stroke-linecap="round" stroke-linejoin="round"/><path d="${dots}" fill="none" stroke="${accent}" stroke-width="${3.5 / s}" stroke-linecap="round"/></g>`;
    });
  });
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cellW * COLUMNS}" height="${cellH * ROWS * 2}">${body}</svg>`))
    .png()
    .toFile(out);
  console.log(`Wrote ${out}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
