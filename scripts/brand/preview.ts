/**
 * pnpm exec tsx scripts/brand/preview.ts <out.png>
 * Renders the three logo marks at 256, 64, 32 and 16 px on ivory and forest into one PNG, for design
 * review. Nothing in the app uses the output.
 */
import sharp from "sharp";
import { type LogoOption, MARK_COLORS, markParts, partsToSvg } from "../../src/components/brand/logo/marks";

async function main(): Promise<void> {
  const out = process.argv[2];
  if (!out) throw new Error("Give an output file, e.g. preview.png");
  const sizes = [256, 64, 32, 16];
  const options: LogoOption[] = [1, 2, 3];
  const cell = 300;
  let body = "";
  options.forEach((opt, row) => {
    (["light", "dark"] as const).forEach((surface, s) => {
      const y = row * cell * 2 + s * cell;
      body += `<rect x="0" y="${y}" width="${cell * 3}" height="${cell}" fill="${surface === "light" ? "#FAF8F2" : "#123D32"}"/>`;
      let x = 20;
      for (const size of sizes) {
        body += `<svg x="${x}" y="${y + 20}" width="${size}" height="${size}" viewBox="0 0 64 64">${partsToSvg(markParts(opt, MARK_COLORS[surface]))}</svg>`;
        x += size + 30;
      }
    });
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cell * 3}" height="${cell * 6}">${body}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(out);
  console.log(`Wrote ${out}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
