/**
 * pnpm brand:build [--default 1|2|3]   (default: DEFAULT_LOGO_OPTION in src/config/brand.ts)
 *
 * Writes every logo file for the three options (LOGO-03, LOGO-04) from the shared layouts in
 * src/components/brand/logo, and copies the default option's favicon, app icons and share image to
 * where Next.js serves them:
 *   public/brand/option-N/  lockups, marks, one-colour versions, icons, favicon.ico, share image
 *   src/app/icon.svg, favicon.ico, apple-icon.png
 *   src/app/[locale]/opengraph-image.png (+ .alt.txt): inside the locale segment, because metadataBase
 *     (set from APP_URL in that layout) only applies to its own segment and below
 *   public/brand/icon-192.png, icon-512.png, icon-maskable-512.png (web app manifest)
 * Run `pnpm brand:wordmarks` first if the business name changes.
 */
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { colors } from "../../src/components/brand/tokens";
import { DEFAULT_LOGO_OPTION } from "../../src/config/brand";
import { lockupLayout, svgDocument } from "../../src/components/brand/logo/lockup";
import {
  LOGO_OPTIONS,
  type LogoLayout,
  type LogoOption,
  logoColors,
  MARK_COLORS,
  markLayout,
  markParts,
  partsToSvg,
} from "../../src/components/brand/logo/marks";

import { WORDMARKS } from "../../src/components/brand/logo/wordmark-paths";

const root = process.cwd();
const TITLE = "SD Mocktail & Event Management";

/** Square icon: mark centred on a forest square. `scale` is the mark's share of the side. */
function iconSvg(option: LogoOption, side: number, scale: number, rounded: boolean): string {
  const size = side * scale;
  const offset = (side - size) / 2;
  const radius = rounded ? side * 0.22 : 0;
  const parts = markParts(option, MARK_COLORS.dark, offset, offset, size);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" width="${side}" height="${side}"><rect width="${side}" height="${side}" rx="${radius}" fill="${colors.forest}"/>${partsToSvg(parts)}</svg>\n`;
}

/** 1200 × 630 share image: forest surface, large mark, both names, one gold pour line. No claims. */
function shareSvg(option: LogoOption): string {
  const W = 1200;
  const H = 630;
  const left = 104;
  const markSize = 184;
  const markTop = 92;
  const en = WORDMARKS.en;
  const bn = WORDMARKS.bn;
  const s = 900 / Math.max(en.width, bn.width);
  const enBase = markTop + markSize + 56 + -en.top * s;
  const bnBase = enBase + (en.bottom + 26 - bn.top) * s;
  const lineY = bnBase + bn.bottom * s + 52;
  const mark = partsToSvg(markParts(option, MARK_COLORS.dark, left, markTop, markSize));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<rect width="${W}" height="${H}" fill="${colors.forest}"/>
${mark}
<path d="${en.d}" fill="${colors.ivory}" transform="translate(${left} ${enBase}) scale(${s})"/>
<path d="${bn.d}" fill="${colors.gold}" transform="translate(${left} ${bnBase}) scale(${s})"/>
<path d="M${left} ${lineY} C${left + 300} ${lineY + 9} ${left + 620} ${lineY - 7} ${W - left - 12} ${lineY}" fill="none" stroke="${colors.gold}" stroke-width="2.5" stroke-linecap="round"/>
<circle cx="${W - left}" cy="${lineY}" r="5" fill="${colors.gold}"/>
</svg>\n`;
}
async function png(svg: string, file: string, size?: { width: number; height: number }): Promise<void> {
  let img = sharp(Buffer.from(svg), { density: 300 });
  if (size) img = img.resize(size.width, size.height);
  await img.png({ compressionLevel: 9 }).toFile(file);
}

/** Minimal ICO writer: PNG images inside an ICO container (supported by every current browser). */
async function ico(svg: string, file: string, sizes: number[]): Promise<void> {
  const images = await Promise.all(sizes.map((s) => sharp(Buffer.from(svg), { density: 300 }).resize(s, s).png().toBuffer()));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * images.length;
  images.forEach((img, i) => {
    const e = Buffer.alloc(16);
    const s = sizes[i]!;
    e.writeUInt8(s >= 256 ? 0 : s, 0);
    e.writeUInt8(s >= 256 ? 0 : s, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(img.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += img.length;
    entries.push(e);
  });
  writeFileSync(file, Buffer.concat([header, ...entries, ...images]));
}

function write(file: string, text: string): void {
  writeFileSync(file, text, "utf8");
}

async function buildOption(option: LogoOption): Promise<void> {
  const dir = path.join(root, "public/brand", `option-${option}`);
  mkdirSync(dir, { recursive: true });
  const docs: [string, LogoLayout, string?][] = [
    ["lockup-light.svg", lockupLayout(option, logoColors("light", false))],
    ["lockup-dark.svg", lockupLayout(option, logoColors("dark", false)), colors.forest],
    ["lockup-mono-forest.svg", lockupLayout(option, logoColors("light", true, colors.forest))],
    ["lockup-mono-ivory.svg", lockupLayout(option, logoColors("dark", true, colors.ivory)), colors.forest],
    ["mark-light.svg", markLayout(option, logoColors("light", false))],
    ["mark-dark.svg", markLayout(option, logoColors("dark", false)), colors.forest],
    ["mark-mono-forest.svg", markLayout(option, logoColors("light", true, colors.forest))],
    ["mark-mono-ivory.svg", markLayout(option, logoColors("dark", true, colors.ivory)), colors.forest],
  ];
  for (const [name, layout, bg] of docs) write(path.join(dir, name), svgDocument(layout, TITLE, bg));

  const favicon = iconSvg(option, 64, 0.8, true);
  write(path.join(dir, "icon.svg"), favicon);
  await ico(favicon, path.join(dir, "favicon.ico"), [16, 32, 48]);
  await png(iconSvg(option, 180, 0.72, false), path.join(dir, "apple-touch-icon.png"), { width: 180, height: 180 });
  await png(iconSvg(option, 192, 0.72, false), path.join(dir, "icon-192.png"), { width: 192, height: 192 });
  await png(iconSvg(option, 512, 0.72, false), path.join(dir, "icon-512.png"), { width: 512, height: 512 });
  await png(iconSvg(option, 512, 0.56, false), path.join(dir, "icon-maskable-512.png"), { width: 512, height: 512 });
  await png(shareSvg(option), path.join(dir, "share-image.png"), { width: 1200, height: 630 });
  console.log(`option ${option}: public/brand/option-${option}/ (${docs.length + 7} files)`);
}

async function main(): Promise<void> {
  const flag = process.argv.indexOf("--default");
  const chosen = flag > -1 ? Number(process.argv[flag + 1]) : DEFAULT_LOGO_OPTION;
  if (!LOGO_OPTIONS.includes(chosen as LogoOption)) throw new Error("--default must be 1, 2 or 3");
  const def = chosen as LogoOption;

  for (const option of LOGO_OPTIONS) await buildOption(option);

  const from = path.join(root, "public/brand", `option-${def}`);
  const app = path.join(root, "src/app");
  copyFileSync(path.join(from, "icon.svg"), path.join(app, "icon.svg"));
  copyFileSync(path.join(from, "favicon.ico"), path.join(app, "favicon.ico"));
  copyFileSync(path.join(from, "apple-touch-icon.png"), path.join(app, "apple-icon.png"));
  const site = path.join(app, "[locale]");
  copyFileSync(path.join(from, "share-image.png"), path.join(site, "opengraph-image.png"));
  write(path.join(site, "opengraph-image.alt.txt"), `${TITLE} logo`);
  for (const name of ["icon-192.png", "icon-512.png", "icon-maskable-512.png"]) {
    copyFileSync(path.join(from, name), path.join(root, "public/brand", name));
  }
  console.log(`Default option ${def} copied to src/app (icon, favicon, apple icon), src/app/[locale] (share image) and public/brand.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
