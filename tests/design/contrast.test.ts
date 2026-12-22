import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { colors, forbiddenOnLight, textPairs, uiPairs } from "@/components/brand/tokens";

/** WCAG 2.2 relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe("colour contrast (COL-01, COL-03, A11Y)", () => {
  for (const p of textPairs) {
    it(`${p.text} on ${p.on} (${p.use}) is at least ${p.min}:1`, () => {
      expect(contrast(colors[p.text], colors[p.on])).toBeGreaterThanOrEqual(p.min);
    });
  }
  for (const p of uiPairs) {
    it(`${p.fg} on ${p.on} (${p.use}) is at least ${p.min}:1`, () => {
      expect(contrast(colors[p.fg], colors[p.on])).toBeGreaterThanOrEqual(p.min);
    });
  }
  it("gold on light really fails, which is why it is banned for text (COL-02)", () => {
    for (const p of forbiddenOnLight) expect(contrast(colors[p.text], colors[p.on])).toBeLessThan(3);
  });
});

describe("tokens in globals.css match tokens.ts", () => {
  const css = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");
  const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
  for (const [name, hex] of Object.entries(colors)) {
    it(`--color-${kebab(name)} is ${hex}`, () => {
      const m = new RegExp(`--color-${kebab(name)}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(css);
      expect(m?.[1]?.toUpperCase()).toBe(hex);
    });
  }
});
