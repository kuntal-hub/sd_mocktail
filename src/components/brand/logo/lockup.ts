import { type LogoColors, type LogoLayout, type LogoOption, markParts, partsToSvg } from "./marks";
import { WORDMARKS } from "./wordmark-paths";

/**
 * Horizontal lockup (LOGO-02, LOGO-03): mark on the left, English name above the Bengali name, both
 * outlined Tiro Bangla. Kept apart from marks.ts because the outlines are large (~46 KB).
 */
const r = (n: number) => Math.round(n * 1000) / 1000;

export function lockupLayout(option: LogoOption, colors: LogoColors): LogoLayout {
  const en = WORDMARKS.en;
  const bn = WORDMARKS.bn;
  const lineGap = 26;
  const enBaseline = -en.top;
  const bnBaseline = enBaseline + en.bottom + lineGap - bn.top;
  const textHeight = bnBaseline + bn.bottom;
  const markSize = textHeight;
  const gap = Math.round(markSize * 0.26);
  const textX = markSize + gap;
  return {
    width: r(textX + Math.max(en.width, bn.width)),
    height: r(textHeight),
    parts: [
      ...markParts(option, colors, 0, 0, markSize),
      { d: en.d, fill: colors.ink, transform: `translate(${r(textX)} ${r(enBaseline)})` },
      { d: bn.d, fill: colors.accent, transform: `translate(${r(textX)} ${r(bnBaseline)})` },
    ],
  };
}

export function svgDocument(layout: LogoLayout, title: string, background?: string): string {
  const bg = background ? `<rect width="100%" height="100%" fill="${background}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" width="${layout.width}" height="${layout.height}" role="img"><title>${title}</title>${bg}${partsToSvg(layout.parts)}</svg>\n`;
}