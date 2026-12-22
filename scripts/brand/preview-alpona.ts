/**
 * pnpm exec tsx scripts/brand/preview-alpona.ts <out.png>
 * Renders the alpona pieces on ivory and forest for design review. Nothing in the app uses the output.
 */
import sharp from "sharp";
import { cornerPaths, dividerMotif, meniscusPaths, rosettePaths } from "../../src/components/brand/alpona/geometry";

function piece(lines: string, dots: string, color: string, scale: number, lineWidth = 1.25): string {
  return `<path d="${lines}" fill="none" stroke="${color}" stroke-width="${lineWidth / scale}" stroke-linecap="round" stroke-linejoin="round"/><path d="${dots}" fill="none" stroke="${color}" stroke-width="${3 / scale}" stroke-linecap="round"/>`;
}

async function main(): Promise<void> {
  const out = process.argv[2];
  if (!out) throw new Error("Give an output file");
  const ro = rosettePaths();
  const dv = dividerMotif();
  const co = cornerPaths();
  const me = meniscusPaths();
  const row = (y: number, bg: string, color: string) => `
<rect x="0" y="${y}" width="1000" height="300" fill="${bg}"/>
<g transform="translate(30 ${y + 40}) scale(1.8)">${piece(ro.lines, ro.dots, color, 1.8)}</g>
<g transform="translate(290 ${y + 120}) scale(2.5)">${piece(dv.lines, dv.dots, color, 2.5)}</g>
<g transform="translate(640 ${y + 40}) scale(1.6)">${piece(co.lines, co.dots, color, 1.6)}</g>
<g transform="translate(800 ${y + 40}) scale(2.2)">${piece(co.lines, co.dots, color, 2.2)}</g>`;
  const meni = `<rect x="0" y="600" width="1000" height="200" fill="#123D32"/>
<g transform="translate(0 680) scale(0.8333 1)"><path d="${me.fill}" fill="#FAF8F2"/><path d="${me.line}" fill="none" stroke="#D6B36A" stroke-width="1.5"/><path d="${me.dots}" fill="none" stroke="#D6B36A" stroke-width="3" stroke-linecap="round"/></g>
<rect x="0" y="744" width="1000" height="56" fill="#FAF8F2"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="800">${row(0, "#FAF8F2", "#7A5C1E")}${row(300, "#123D32", "#D6B36A")}${meni}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(out);
  console.log(`Wrote ${out}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
