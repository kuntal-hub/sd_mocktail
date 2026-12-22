/**
 * Original alpona geometry (DESIGN-SYSTEM §1.3, §4.2): petals, dots and rings computed from simple
 * polar rules, so nothing is traced from existing artwork. All outputs are SVG path strings.
 * Dots are zero-length segments drawn with round caps: with `vector-effect: non-scaling-stroke` they
 * stay perfect circles of the stroke width at any size, even inside stretched SVGs.
 */
const r = (n: number) => Math.round(n * 100) / 100;

export interface Point {
  x: number;
  y: number;
}

export function polar(cx: number, cy: number, radius: number, angle: number): Point {
  return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
}

/** An almond petal from `inner` to `outer` along `angle`; `width` is its half-angle spread factor. */
export function petal(cx: number, cy: number, angle: number, inner: number, outer: number, width = 0.32): string {
  const a = polar(cx, cy, inner, angle);
  const b = polar(cx, cy, outer, angle);
  const mid = (inner + outer) / 2;
  const spread = ((outer - inner) * width) / mid;
  const c1 = polar(cx, cy, mid, angle - spread);
  const c2 = polar(cx, cy, mid, angle + spread);
  return `M${r(a.x)} ${r(a.y)}Q${r(c1.x)} ${r(c1.y)} ${r(b.x)} ${r(b.y)}Q${r(c2.x)} ${r(c2.y)} ${r(a.x)} ${r(a.y)}Z`;
}

export function dot(p: Point): string {
  return `M${r(p.x)} ${r(p.y)}l0 0`;
}

export function circle(cx: number, cy: number, radius: number): string {
  return `M${r(cx - radius)} ${r(cy)}a${r(radius)} ${r(radius)} 0 1 0 ${r(radius * 2)} 0a${r(radius)} ${r(radius)} 0 1 0 ${r(-radius * 2)} 0Z`;
}

/** `count` petals evenly around a centre, starting at the top; `offset` turns the ring by a fraction of a step. */
export function petalRing(cx: number, cy: number, count: number, inner: number, outer: number, offset = 0, width?: number): string {
  const step = (Math.PI * 2) / count;
  return Array.from({ length: count }, (_, k) => petal(cx, cy, -Math.PI / 2 + (k + offset) * step, inner, outer, width)).join("");
}

export function dotRing(cx: number, cy: number, count: number, radius: number, offset = 0): string {
  const step = (Math.PI * 2) / count;
  return Array.from({ length: count }, (_, k) => dot(polar(cx, cy, radius, -Math.PI / 2 + (k + offset) * step))).join("");
}

/** Point on a cubic Bézier, used to place dots along curved lines. */
export function bezierPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

/** The rosette used by empty states and loading (viewBox 0 0 120 120). */
export function rosettePaths(): { lines: string; dots: string } {
  const c = 60;
  return {
    lines: [
      circle(c, c, 6),
      petalRing(c, c, 8, 9, 27, 0, 0.36),
      petalRing(c, c, 8, 14, 24, 0.5, 0.28),
      circle(c, c, 33),
      petalRing(c, c, 16, 36, 52, 0, 0.3),
      circle(c, c, 57),
    ].join(""),
    dots: [dot({ x: c, y: c }), dotRing(c, c, 16, 30, 0.5), dotRing(c, c, 16, 46, 0.5)].join(""),
  };
}

/** The divider's centre motif (viewBox 0 0 120 24): a small flower flanked by leaves and dots. */
export function dividerMotif(): { lines: string; dots: string } {
  const cy = 12;
  const leaf = (x0: number, x1: number, up: boolean) => {
    const dir = up ? -1 : 1;
    const mx = (x0 + x1) / 2;
    return `M${x0} ${cy}Q${mx} ${cy + dir * 7} ${x1} ${cy}Q${mx} ${cy + dir * 1.5} ${x0} ${cy}Z`;
  };
  return {
    lines: [
      petalRing(60, cy, 6, 2.6, 10, 0, 0.42),
      circle(60, cy, 2.2),
      leaf(44, 32, true),
      leaf(44, 32, false),
      leaf(76, 88, true),
      leaf(76, 88, false),
      `M0 ${cy}H28M92 ${cy}H120`,
    ].join(""),
    dots: [dot({ x: 24, y: cy - 5 }), dot({ x: 24, y: cy + 5 }), dot({ x: 96, y: cy - 5 }), dot({ x: 96, y: cy + 5 }), dot({ x: 18, y: cy }), dot({ x: 102, y: cy })].join(""),
  };
}

/** Top-left corner motif (viewBox 0 0 64 64); other corners are mirrored with CSS. */
export function cornerPaths(): { lines: string; dots: string } {
  const d = Math.PI / 4;
  return {
    lines: [
      // two arms meeting at the corner with a rounded swing
      "M4 62V16Q4 4 16 4H62",
      "M10.5 62V21Q10.5 10.5 21 10.5H62",
      // a three-petal flower inside the arms, opening towards the content
      petal(15, 15, d, 3, 21, 0.4),
      petal(15, 15, d - 0.62, 4, 15, 0.36),
      petal(15, 15, d + 0.62, 4, 15, 0.36),
    ].join(""),
    dots: [
      dot({ x: 15, y: 15 }),
      dot({ x: 38, y: 17 }),
      dot({ x: 47, y: 17 }),
      dot({ x: 56, y: 17 }),
      dot({ x: 17, y: 38 }),
      dot({ x: 17, y: 47 }),
      dot({ x: 17, y: 56 }),
    ].join(""),
  };
}
/** The meniscus horizon (viewBox 0 0 1200 64), as the fill edge and the ornament line just above it. */
export const MENISCUS = {
  p0: { x: 0, y: 38 },
  p1: { x: 320, y: 14 },
  p2: { x: 820, y: 60 },
  p3: { x: 1200, y: 26 },
} as const;

export function meniscusPaths(): { fill: string; line: string; dots: string } {
  const { p0, p1, p2, p3 } = MENISCUS;
  const lift = 9;
  const line = `M${p0.x} ${p0.y - lift}C${p1.x} ${p1.y - lift} ${p2.x} ${p2.y - lift} ${p3.x} ${p3.y - lift}`;
  const dots = Array.from({ length: 11 }, (_, i) => {
    const p = bezierPoint(p0, p1, p2, p3, (i + 1) / 12);
    return dot({ x: p.x, y: p.y - lift - 7 });
  }).join("");
  return {
    fill: `M${p0.x} ${p0.y}C${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y}V64H0Z`,
    line,
    dots,
  };
}
