/**
 * Geometry of the three original logo marks (DESIGN-SYSTEM §4.1, LOGO-01). Pure data, shared by the
 * React components and by scripts/brand/build-brand.ts, which writes the static SVG and PNG files.
 * Every mark sits in a 64 × 64 box. "ink" is the main colour (forest on light, ivory on dark);
 * "accent" is the gold line (gold-ink on light, gold on dark). One-colour versions draw both in ink.
 */
export type LogoOption = 1 | 2 | 3;
export const LOGO_OPTIONS: readonly LogoOption[] = [1, 2, 3];

export interface MarkShape {
  d: string;
  tone: "ink" | "accent";
  /** stroked line of this width, or a filled shape when absent */
  stroke?: number;
}

export interface MarkDefinition {
  option: LogoOption;
  name: string;
  concept: string;
  shapes: MarkShape[];
}

const r = (n: number) => Math.round(n * 100) / 100;

/** Option 1, The Pour: a falling stream curls into the S; the D is a tumbler holding the liquid line. */
const pour: MarkDefinition = {
  option: 1,
  name: "The Pour",
  concept: "A gold stream falls and curls into an S; the D is the profile of a tumbler with its liquid line.",
  shapes: [
    {
      tone: "accent",
      stroke: 4.2,
      d: "M27 4 C27 11 26.5 15 21.5 17.2 C15 20 9.5 22.6 9.5 28.6 C9.5 34.4 14.4 36.2 19.4 37.2 C25.2 38.4 29.4 41 29.4 46.8 C29.4 52.4 24.6 55.6 18.6 55.6 C14 55.6 10.6 53.8 8.4 50.8",
    },
    {
      tone: "ink",
      stroke: 4.2,
      d: "M35.5 18.5 V55.5 H44 C52.8 55.5 58.6 48.4 58.6 37 C58.6 25.6 52.8 18.5 44 18.5 Z",
    },
    { tone: "accent", stroke: 2.4, d: "M37.6 40.4 C43 42.4 49.6 42.4 56.4 40" },
  ],
};

/** Petal-and-dot ring for option 2, generated from polar geometry (original, not traced). */
function alponaRing(cx: number, cy: number, inner: number, outer: number, petals: number): MarkShape[] {
  const shapes: MarkShape[] = [];
  const petalPaths: string[] = [];
  const dotPaths: string[] = [];
  const step = (Math.PI * 2) / petals;
  for (let k = 0; k < petals; k++) {
    const a = k * step - Math.PI / 2;
    const half = step * 0.22;
    const x0 = cx + inner * Math.cos(a);
    const y0 = cy + inner * Math.sin(a);
    const x1 = cx + outer * Math.cos(a);
    const y1 = cy + outer * Math.sin(a);
    const mid = (inner + outer) / 2 + 0.6;
    const cl = { x: cx + mid * Math.cos(a - half), y: cy + mid * Math.sin(a - half) };
    const cr = { x: cx + mid * Math.cos(a + half), y: cy + mid * Math.sin(a + half) };
    petalPaths.push(
      `M${r(x0)} ${r(y0)} Q${r(cl.x)} ${r(cl.y)} ${r(x1)} ${r(y1)} Q${r(cr.x)} ${r(cr.y)} ${r(x0)} ${r(y0)} Z`,
    );
    const ad = a + step / 2;
    const dr = (inner + outer) / 2;
    const dx = cx + dr * Math.cos(ad);
    const dy = cy + dr * Math.sin(ad);
    const rad = 0.95;
    dotPaths.push(`M${r(dx - rad)} ${r(dy)} a${rad} ${rad} 0 1 0 ${r(rad * 2)} 0 a${rad} ${rad} 0 1 0 ${r(-rad * 2)} 0 Z`);
  }
  shapes.push({ tone: "accent", d: petalPaths.join(" ") });
  shapes.push({ tone: "accent", d: dotPaths.join(" ") });
  return shapes;
}

/** Option 2, Alpona seal: a petal ring around an SD whose D-spine becomes the stem of a coupe glass. */
const seal: MarkDefinition = {
  option: 2,
  name: "Alpona seal",
  concept: "An original alpona ring of petals and dots around SD; the D's spine continues as a coupe glass stem.",
  shapes: [
    { tone: "accent", stroke: 1.4, d: "M32 1.8 A30.2 30.2 0 1 1 31.99 1.8 Z" },
    ...alponaRing(32, 32, 23.2, 29, 16),
    { tone: "accent", stroke: 1.1, d: "M32 9.4 A22.6 22.6 0 1 1 31.99 9.4 Z" },
    {
      tone: "ink",
      stroke: 3.2,
      d: "M29.4 21.6 C28.2 19.6 26.4 18.8 24 18.8 C20.6 18.8 18.6 20.8 18.6 23.4 C18.6 26.4 21.2 27.4 24 28.2 C27 29 29.8 30.2 29.8 33.6 C29.8 36.6 27.4 38.6 23.8 38.6 C21 38.6 19 37.4 17.8 35.4",
    },
    { tone: "ink", stroke: 3.2, d: "M34.4 18.8 V38.6 H37.6 C42.8 38.6 46.2 35 46.2 28.7 C46.2 22.4 42.8 18.8 37.6 18.8 Z" },
    { tone: "ink", stroke: 2.4, d: "M34.4 38.6 V45.6 M29.6 46 C31.4 45.2 37.4 45.2 39.2 46" },
  ],
};

/** Option 3, Rim mark: a geometric SD; the D's counter is a glass seen from above with a meniscus and a citrus wheel. */
const rim: MarkDefinition = {
  option: 3,
  name: "Rim mark",
  concept: "A geometric SD built for small sizes; the D's counter is a glass holding a drink, with a citrus half-wheel floating on the meniscus.",
  shapes: [
    { tone: "ink", stroke: 6, d: "M29 15 H19.5 A8.5 8.5 0 0 0 19.5 32 H21.5 A8.5 8.5 0 0 1 21.5 49 H9" },
    { tone: "ink", stroke: 6, d: "M36 15 V49 H42 A17 17 0 0 0 42 15 Z" },
    // the drink: liquid filling the counter below a slightly curved meniscus
    { tone: "accent", d: "M38.5 35.2 C44 36.7 50 36.7 55.7 35 A14 14 0 0 1 42 46.5 H38.5 Z" },
    // a citrus half-wheel floating on the surface
    { tone: "accent", d: "M43.6 35.4 A3.6 3.6 0 0 1 50.8 35.4 Z" },
  ],
};

export const MARKS: Record<LogoOption, MarkDefinition> = { 1: pour, 2: seal, 3: rim };

export type Surface = "light" | "dark";
export type MarkVariant = "color" | "mono";

export const MARK_COLORS = {
  light: { ink: "#123D32", accent: "#7A5C1E" },
  dark: { ink: "#FAF8F2", accent: "#D6B36A" },
} as const;

/** A drawable path; marks and lockups are lists of these (React renders them, scripts serialise them). */
export interface SvgPart {
  d: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  transform?: string;
}

export interface LogoLayout {
  width: number;
  height: number;
  parts: SvgPart[];
}

export interface LogoColors {
  ink: string;
  accent: string;
}

/** Full colour for a surface, or one colour (default: the surface's ink) for both tones. */
export function logoColors(surface: Surface, mono: boolean, monoColor?: string): LogoColors {
  if (mono) {
    const c = monoColor ?? MARK_COLORS[surface].ink;
    return { ink: c, accent: c };
  }
  return MARK_COLORS[surface];
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function markParts(option: LogoOption, colors: LogoColors, x = 0, y = 0, size = 64): SvgPart[] {
  const s = size / 64;
  const transform = x === 0 && y === 0 && s === 1 ? undefined : `translate(${r3(x)} ${r3(y)}) scale(${r3(s)})`;
  return MARKS[option].shapes.map((shape) => {
    const color = colors[shape.tone];
    return shape.stroke
      ? { d: shape.d, stroke: color, strokeWidth: shape.stroke, transform }
      : { d: shape.d, fill: color, transform };
  });
}

export function markLayout(option: LogoOption, colors: LogoColors): LogoLayout {
  return { width: 64, height: 64, parts: markParts(option, colors) };
}

export function partsToSvg(parts: SvgPart[]): string {
  return parts
    .map((p) => {
      const t = p.transform ? ` transform="${p.transform}"` : "";
      return p.stroke
        ? `<path d="${p.d}" fill="none" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${t}/>`
        : `<path d="${p.d}" fill="${p.fill}"${t}/>`;
    })
    .join("");
}