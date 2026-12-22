import { readFileSync } from "node:fs";
import type * as HarfBuzz from "harfbuzzjs";

/**
 * Text → SVG outline path, shaped by HarfBuzz so Bengali conjuncts, reph and vowel signs come out
 * exactly as a browser would draw them (§18.3: never draw Bengali glyph by glyph).
 * harfbuzzjs loads WebAssembly with top-level await, so it is imported dynamically.
 */
export interface OutlinedText {
  /** path with the baseline at y = 0 (glyphs extend upwards into negative y) */
  d: string;
  width: number;
  ascent: number;
  descent: number;
  /** ink bounds (from outline points, control points included) */
  top: number;
  bottom: number;
}

export interface LoadedFont {
  hb: typeof HarfBuzz;
  font: HarfBuzz.Font;
}

const round = (n: number) => Math.round(n * 100) / 100;

export async function loadFont(file: string): Promise<LoadedFont> {
  const hb = await import("harfbuzzjs");
  const blob = new hb.Blob(readFileSync(file));
  const face = new hb.Face(blob);
  return { hb, font: new hb.Font(face) };
}

export function outlineText(
  { hb, font }: LoadedFont,
  text: string,
  size: number,
  options: { language?: string; features?: string[] } = {},
): OutlinedText {
  const scale = size / font.face.upem;
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  if (options.language) buffer.setLanguage(options.language);
  const features = (options.features ?? [])
    .map((f) => hb.Feature.fromString(f))
    .filter((f): f is HarfBuzz.Feature => f !== undefined);
  hb.shape(font, buffer, features);

  const infos = buffer.getGlyphInfos();
  const positions = buffer.getGlyphPositions();
  const parts: string[] = [];
  let penX = 0;
  let top = 0;
  let bottom = 0;
  infos.forEach((info, i) => {
    const pos = positions[i]!;
    const ox = penX + pos.xOffset;
    const oy = pos.yOffset;
    for (const cmd of font.glyphToJson(info.codepoint)) {
      const v = cmd.values;
      const pts: string[] = [];
      for (let k = 0; k + 1 < v.length; k += 2) {
        const y = -(oy + v[k + 1]!) * scale;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        pts.push(`${round((ox + v[k]!) * scale)} ${round(y)}`);
      }
      parts.push(`${cmd.type}${pts.join(" ")}`);
    }
    penX += pos.xAdvance;
  });
  const ext = font.hExtents();
  return {
    d: parts.join(""),
    width: round(penX * scale),
    ascent: round(ext.ascender * scale),
    descent: round(-ext.descender * scale),
    top: round(top),
    bottom: round(bottom),
  };
}
