import { circle, petalRing } from "../../src/components/brand/alpona/geometry";

/**
 * Original paper-cut scenes that stand in for photos during development (D-091). Drawn in code, in
 * the brand colours. They show ideas, not work done: every picture carries its label (sample-pictures.ts).
 */
const C = {
  night: "#0C2C24",
  forest: "#123D32",
  emerald: "#174B3B",
  gold: "#D6B36A",
  brass: "#A97F35",
  ivory: "#FAF8F2",
  cloth: "#F1EDE2",
  shade: "#DDD5C2",
  marigold: "#E9972F",
  marigoldDark: "#C66F1B",
  red: "#A3312A",
  wine: "#611F30",
  rose: "#DB9A98",
  blush: "#F0D3CC",
  leaf: "#4C8656",
  leafDark: "#2B5E3C",
  clay: "#B4623E",
  jute: "#C9AB79",
  wood: "#7A5236",
  sky: "#2A4E63",
};

const n = (v: number) => Math.round(v * 10) / 10;
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0, more = "") =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${fill}" ${more}/>`;
const disc = (x: number, y: number, r: number, fill: string, more = "") => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${more}/>`;
const oval = (x: number, y: number, rx: number, ry: number, fill: string, more = "") =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${more}/>`;
const shape = (d: string, fill: string, more = "") => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d: string, stroke: string, width: number, more = "") =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const times = (count: number, draw: (i: number) => string) => Array.from({ length: count }, (_, i) => draw(i)).join("");

/** Same picture every time: a small fixed-seed generator instead of Math.random. */
function steady(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const glow = (x: number, y: number, r: number, strength = 0.75) => disc(x, y, r, "url(#glow)", `opacity="${strength}"`);
const shadow = (x: number, y: number, rx: number, ry: number, opacity = 0.35) => oval(x, y, rx, ry, "#000", `opacity="${opacity}" filter="url(#soft)"`);

function marigold(x: number, y: number, r: number, deep = false): string {
  const [outer, inner] = deep ? [C.red, "#C94A3A"] : [C.marigoldDark, C.marigold];
  return disc(x, y, r, outer) + shape(petalRing(x, y, 10, r * 0.2, r * 0.98, 0, 0.42), inner) + disc(x, y, r * 0.32, outer);
}

/** Marigolds hung between two points. */
function garland(x1: number, y1: number, x2: number, y2: number, sag: number, r = 15): string {
  const count = Math.max(4, Math.round((Math.hypot(x2 - x1, y2 - y1) + sag * 1.4) / (r * 1.7)));
  return times(count + 1, (i) => {
    const t = i / count;
    return marigold(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + sag * 4 * t * (1 - t), r, i % 5 === 2);
  });
}
function strand(x: number, y: number, length: number, r = 13): string {
  const count = Math.round(length / (r * 1.7));
  const end = y + count * r * 1.7;
  return times(count, (i) => marigold(x, y + i * r * 1.7, r, i % 4 === 3)) + shape(`M${x} ${end - r}q${r * 1.5} ${r * 2} 0 ${r * 4}q${-r * 1.5} ${-r * 2} 0 ${-r * 4}Z`, C.leaf);
}

/** Warm bulbs on a wire. */
function bulbs(x1: number, y1: number, x2: number, y2: number, sag: number, count: number): string {
  const wire = line(`M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag * 2} ${x2} ${y2}`, C.night, 4);
  return (
    wire +
    times(count, (i) => {
      const t = (i + 0.5) / count;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t + sag * 4 * t * (1 - t) + 16;
      return glow(x, y, 62, 0.55) + disc(x, y, 10, "#FFE6AE");
    })
  );
}

const rosette = (x: number, y: number, r: number, colour: string, opacity = 1) =>
  line(
    [petalRing(x, y, 8, r * 0.12, r * 0.42, 0, 0.36), petalRing(x, y, 16, r * 0.5, r * 0.82, 0.5, 0.18), circle(x, y, r * 0.46), circle(x, y, r * 0.88), circle(x, y, r)].join(""),
    colour,
    Math.max(3, r * 0.022),
    `opacity="${opacity}"`,
  ) + times(24, (i) => disc(x + Math.cos((i / 24) * 6.283) * r * 0.94, y + Math.sin((i / 24) * 6.283) * r * 0.94, r * 0.018, colour, `opacity="${opacity}"`));

/** The outline of a pointed Bengal arch standing on `base`. */
const archPath = (x: number, base: number, w: number, h: number) =>
  `M${x - w / 2} ${base}V${base - h * 0.55}C${x - w / 2} ${base - h * 0.82} ${x - w * 0.2} ${base - h * 0.86} ${x} ${base - h}C${x + w * 0.2} ${base - h * 0.86} ${x + w / 2} ${base - h * 0.82} ${x + w / 2} ${base - h * 0.55}V${base}Z`;

function lamp(x: number, base: number, s = 1): string {
  return (
    glow(x, base - 208 * s, 130 * s, 0.9) +
    shape(`M${x - 46 * s} ${base}Q${x} ${base - 34 * s} ${x + 46 * s} ${base}Z`, C.brass) +
    rect(x - 6 * s, base - 170 * s, 12 * s, 150 * s, C.gold) +
    times(3, (i) => oval(x, base - (50 + i * 42) * s, 15 * s, 7 * s, C.brass)) +
    shape(`M${x - 42 * s} ${base - 184 * s}Q${x} ${base - 134 * s} ${x + 42 * s} ${base - 184 * s}Z`, C.gold) +
    shape(`M${x} ${base - 246 * s}q${20 * s} ${34 * s} 0 ${58 * s}q${-20 * s} ${-24 * s} 0 ${-58 * s}Z`, "#FFD98A")
  );
}

function bananaPlant(x: number, base: number, s = 1, flip = 1): string {
  const leaf = (dx: number, dy: number, w: number, tone: string) =>
    shape(`M${x} ${base - 250 * s}Q${x + dx * 0.35 * flip * s} ${base - (250 + dy + w) * s} ${x + dx * flip * s} ${base - (250 + dy * 0.5) * s}Q${x + dx * 0.55 * flip * s} ${base - (250 + dy * 0.45) * s} ${x} ${base - 250 * s}Z`, tone);
  return (
    rect(x - 15 * s, base - 260 * s, 30 * s, 260 * s, C.leaf, 12) +
    leaf(-190, 90, 90, C.leafDark) +
    leaf(200, 110, 90, C.leafDark) +
    leaf(-130, 250, 60, C.leaf) +
    leaf(120, 270, 60, C.leaf) +
    leaf(20, 330, 70, "#5E9A66")
  );
}

/** A tall mocktail: tinted glass, ice, a citrus wheel on the rim and a straw. */
function mocktail(x: number, base: number, h: number, [top, bottom]: [string, string], fruit: string, id: string): string {
  const w = h * 0.4;
  const rim = base - h;
  const at = (t: number) => (w / 2) * (1 - 0.2 * t); // half width at depth t
  const cup = (from: number, to: number, inset: number) =>
    `M${x - at(from) + inset} ${rim + h * from}L${x - at(to) + inset} ${rim + h * to}Q${x} ${rim + h * to + h * 0.03} ${x + at(to) - inset} ${rim + h * to}L${x + at(from) - inset} ${rim + h * from}Z`;
  const rnd = steady(Math.round(x + h));
  return (
    shadow(x, base + h * 0.02, w * 0.62, h * 0.05) +
    line(`M${x + w * 0.02} ${base - h * 0.2}L${x + w * 0.42} ${rim - h * 0.3}`, C.gold, h * 0.022) +
    `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>` +
    shape(cup(0, 0.98, 0), C.ivory, 'opacity="0.2"') +
    shape(cup(0.2, 0.93, w * 0.05), `url(#${id})`, 'opacity="0.94"') +
    times(4, (i) => {
      const s = w * 0.23;
      const ix = x - w * 0.24 + (i % 2) * w * 0.3;
      const iy = rim + h * (0.24 + 0.16 * i);
      return rect(ix, iy, s, s, "#fff", 6, `opacity="0.28" transform="rotate(${n(rnd() * 50 - 25)} ${n(ix)} ${n(iy)})"`);
    }) +
    times(14, () => disc(x - w * 0.36 + rnd() * w * 0.72, rim + h * (0.25 + rnd() * 0.6), 2 + rnd() * h * 0.007, "#fff", 'opacity="0.55"')) +
    shape(`M${x - w * 0.38} ${rim + h * 0.05}L${x - w * 0.31} ${rim + h * 0.88}L${x - w * 0.25} ${rim + h * 0.88}L${x - w * 0.29} ${rim + h * 0.05}Z`, "#fff", 'opacity="0.3"') +
    line(`M${x - w / 2} ${rim}H${x + w / 2}`, C.gold, h * 0.014) +
    citrus(x - w * 0.46, rim - h * 0.01, h * 0.13, fruit) +
    shape(`M${x + w * 0.2} ${rim + h * 0.12}q${w * 0.3} ${-h * 0.2} ${w * 0.05} ${-h * 0.28}q${-w * 0.3} ${h * 0.12} ${-w * 0.05} ${h * 0.28}Z`, C.leaf)
  );
}
const citrus = (x: number, y: number, r: number, colour: string) =>
  disc(x, y, r, colour) + disc(x, y, r * 0.87, "#FFF6DC") + shape(petalRing(x, y, 8, r * 0.1, r * 0.8, 0, 0.46), colour, 'opacity="0.85"');

function flower(x: number, y: number, r: number, colour: string, heart: string = C.gold): string {
  return shape(petalRing(x, y, 7, r * 0.12, r, 0, 0.5), colour) + shape(petalRing(x, y, 7, r * 0.1, r * 0.66, 0.5, 0.45), "#fff", 'opacity="0.28"') + disc(x, y, r * 0.2, heart);
}
const leafAt = (x: number, y: number, length: number, angle: number, tone: string = C.leaf) =>
  shape(`M${n(x)} ${n(y)}q${n(length * 0.5)} ${n(-length * 0.3)} ${n(length)} 0q${n(-length * 0.5)} ${n(length * 0.3)} ${n(-length)} 0Z`, tone, `transform="rotate(${n(angle)} ${n(x)} ${n(y)})"`);

/** Flowers and leaves scattered inside a band. */
function flowerBank(x: number, y: number, w: number, h: number, count: number, colours: string[], seed: number, size = 46): string {
  const rnd = steady(seed);
  const spots = Array.from({ length: count }, (_, i) => ({ x: x + rnd() * w, y: y + rnd() * h, r: size * (0.6 + rnd() * 0.6), c: colours[i % colours.length]!, a: rnd() * 360 }));
  return spots.map((s) => leafAt(s.x, s.y, s.r * 1.9, s.a, s.r > size ? C.leafDark : C.leaf)).join("") + spots.map((s) => flower(s.x, s.y, s.r, s.c)).join("");
}

function plate(x: number, y: number, r: number): string {
  return (
    shadow(x + r * 0.04, y + r * 0.09, r * 1.02, r) +
    disc(x, y, r, C.brass) +
    disc(x, y, r * 0.96, C.gold) +
    disc(x, y, r * 0.86, "#C49F55") +
    line(petalRing(x, y, 32, r * 0.87, r * 0.95, 0, 0.1), C.brass, r * 0.008)
  );
}
const bowl = (x: number, y: number, r: number, food: string) =>
  shadow(x + r * 0.08, y + r * 0.12, r, r, 0.3) + disc(x, y, r, C.brass) + disc(x, y, r * 0.9, C.gold) + disc(x, y, r * 0.74, food) + disc(x - r * 0.2, y - r * 0.24, r * 0.2, "#fff", 'opacity="0.18"');
function rice(x: number, y: number, r: number): string {
  const rnd = steady(Math.round(x + y));
  return (
    disc(x, y, r, "#F4E3B0") +
    times(150, () => {
      const a = rnd() * 6.283;
      const d = Math.sqrt(rnd()) * r;
      return `<ellipse cx="${n(x + Math.cos(a) * d)}" cy="${n(y + Math.sin(a) * d)}" rx="9" ry="3.4" fill="${rnd() > 0.5 ? "#FFFBEA" : "#EBCF86"}" transform="rotate(${n(rnd() * 180)} ${n(x + Math.cos(a) * d)} ${n(y + Math.sin(a) * d)})"/>`;
    })
  );
}

const nightSky = (w: number, h: number) => rect(0, 0, w, h, "url(#night)");
const floor = (y: number, w: number, h: number, colour: string) => rect(0, y, w, h - y, colour);
const chair = (x: number, base: number, s: number, frame: string, seat: string) =>
  shape(archPath(x, base - 70 * s, 84 * s, 150 * s), frame) +
  shape(archPath(x, base - 78 * s, 60 * s, 122 * s), seat) +
  rect(x - 50 * s, base - 78 * s, 100 * s, 20 * s, seat, 8) +
  rect(x - 44 * s, base - 60 * s, 10 * s, 60 * s, frame) +
  rect(x + 34 * s, base - 60 * s, 10 * s, 60 * s, frame);

export interface SampleScene {
  slug: string;
  width: number;
  height: number;
  title: { en: string; bn: string };
  eventType: string | null;
  categories: string[];
  theme: string | null;
  featured?: boolean;
  draw: () => string;
}

const LAND = { width: 1600, height: 1200 };
const PORTRAIT = { width: 1200, height: 1600 };

export const SAMPLE_SCENES: SampleScene[] = [
  {
    slug: "wedding-mandap",
    ...LAND,
    title: { en: "Wedding mandap with marigolds", bn: "গাঁদাফুলে সাজানো বিয়ের মণ্ডপ" },
    eventType: "wedding",
    categories: ["decoration", "flower-decoration"],
    theme: "bengali-traditional",
    featured: true,
    draw: () =>
      nightSky(1600, 1200) +
      glow(800, 560, 620, 0.5) +
      floor(960, 1600, 1200, C.wine) +
      shape("M330 960H1270L1400 1200H200Z", C.red) +
      `<g transform="translate(800 1080) scale(1 0.32)">${rosette(0, 0, 330, C.ivory, 0.9)}</g>` +
      shape(`${archPath(800, 960, 940, 820)}${archPath(800, 960, 760, 660)}`, C.ivory, 'fill-rule="evenodd"') +
      line(archPath(800, 960, 850, 740), C.gold, 7) +
      shape(archPath(800, 960, 760, 660), "url(#drape)") +
      garland(425, 560, 800, 470, 90, 19) +
      garland(800, 470, 1175, 560, 90, 19) +
      times(5, (i) => strand(470 + i * 26, 600 - i * 10, 230 - i * 38)) +
      times(5, (i) => strand(1130 - i * 26, 600 - i * 10, 230 - i * 38)) +
      bananaPlant(230, 980, 1.35) +
      bananaPlant(1370, 980, 1.35, -1) +
      rect(620, 850, 360, 110, C.brass, 10) +
      rect(620, 850, 360, 26, C.gold, 10) +
      garland(630, 884, 970, 884, 34, 13) +
      lamp(520, 1000, 1.05) +
      lamp(1080, 1000, 1.05) +
      garland(0, 40, 800, 20, 110, 20) +
      garland(800, 20, 1600, 40, 110, 20),
  },
  {
    slug: "wedding-entrance",
    ...PORTRAIT,
    title: { en: "Entrance walk under lights", bn: "আলোয় সাজানো প্রবেশপথ" },
    eventType: "wedding",
    categories: ["lighting", "decoration"],
    theme: "royal",
    featured: true,
    draw: () =>
      nightSky(1200, 1600) +
      floor(1180, 1200, 1600, C.night) +
      shape("M480 1180H720L1010 1600H190Z", C.wine) +
      times(4, (k) => {
        const i = 3 - k; // the far arch first
        const s = 1 - i * 0.2;
        const base = 1500 - i * 105;
        return (
          glow(600, base - 760 * s, 430 * s, 0.28) +
          shape(`${archPath(600, base, 1040 * s, 1290 * s)}${archPath(600, base, 880 * s, 1130 * s)}`, i % 2 ? C.gold : C.ivory, 'fill-rule="evenodd"') +
          line(archPath(600, base, 960 * s, 1210 * s), i % 2 ? C.ivory : C.gold, 6 * s) +
          garland(600 - 430 * s, base - 660 * s, 600 + 430 * s, base - 660 * s, -330 * s, 17 * s)
        );
      }) +
      bulbs(0, 90, 1200, 60, 90, 9) +
      lamp(120, 1540, 1.2) +
      lamp(1080, 1540, 1.2),
  },
  {
    slug: "reception-stage",
    ...LAND,
    title: { en: "Reception stage in green and gold", bn: "সবুজ-সোনালি বৌভাতের মঞ্চ" },
    eventType: "reception",
    categories: ["decoration", "lighting"],
    theme: "royal",
    featured: true,
    draw: () =>
      rect(0, 0, 1600, 1200, C.forest) +
      times(17, (i) => shape(`M${i * 100 - 20} 0H${i * 100 + 40}Q${i * 100 + 20} 480 ${i * 100 + 34} 900H${i * 100 - 14}Q${i * 100} 480 ${i * 100 - 20} 0Z`, C.emerald, 'opacity="0.9"')) +
      glow(800, 460, 560, 0.55) +
      times(3, (i) => shape(archPath([420, 1180, 800][i]!, 900, [380, 380, 540][i]!, [560, 560, 740][i]!), i === 2 ? C.gold : C.brass) + shape(archPath([420, 1180, 800][i]!, 900, [340, 340, 490][i]!, [520, 520, 690][i]!), i === 2 ? C.ivory : C.cloth)) +
      rosette(800, 470, 150, C.gold) +
      floor(900, 1600, 1200, C.night) +
      shape("M180 900H1420L1520 1010H80Z", C.brass) +
      rect(80, 1010, 1440, 60, C.gold) +
      garland(90, 1030, 800, 1030, 30, 13) +
      garland(800, 1030, 1510, 1030, 30, 13) +
      rect(590, 740, 420, 150, C.wine, 30) +
      rect(560, 790, 70, 120, C.wine, 24) +
      rect(970, 790, 70, 120, C.wine, 24) +
      rect(620, 830, 360, 60, "#7D2A3F", 16) +
      line("M590 748Q800 690 1010 748", C.gold, 8) +
      flowerBank(190, 830, 230, 80, 16, [C.ivory, C.rose, C.blush], 11, 38) +
      flowerBank(1180, 830, 230, 80, 16, [C.ivory, C.rose, C.blush], 29, 38) +
      bulbs(0, 40, 1600, 40, 110, 13),
  },
  {
    slug: "reception-thali",
    ...LAND,
    title: { en: "A bou bhat plate", bn: "বৌভাতের থালা" },
    eventType: "reception",
    categories: ["catering"],
    theme: "bengali-traditional",
    featured: true,
    draw: () =>
      rect(0, 0, 1600, 1200, C.red) +
      times(9, (i) => line(`M0 ${i * 150 + 30}H1600`, "#8D2822", 26)) +
      shape("M60 640Q340 90 860 110T1560 420Q1420 1010 820 1090T60 640Z", C.leafDark) +
      shape("M90 640Q360 130 860 145T1525 425Q1390 975 820 1052T90 640Z", C.leaf) +
      line("M90 640Q700 540 1525 425", "#8DBB86", 10) +
      times(16, (i) => line(`M${190 + i * 84} ${632 - i * 13}q60 -${150 + (i % 4) * 14} 130 -${230 - Math.abs(8 - i) * 14}`, "#6BA06F", 4, 'opacity="0.55"')) +
      plate(800, 600, 380) +
      rice(770, 630, 150) +
      shape("M700 540q80 -60 160 0q-80 40 -160 0Z", C.marigold) +
      bowl(560, 440, 84, "#8A4B1E") +
      bowl(750, 340, 84, "#B5471F") +
      bowl(955, 365, 84, "#D9A23A") +
      bowl(1085, 520, 84, "#7B2F1B") +
      bowl(1080, 715, 84, "#F3E7CF") +
      disc(545, 640, 34, "#F6F0E2") +
      disc(545, 640, 20, "#fff") +
      citrus(600, 780, 46, "#A7C24B") +
      times(3, (i) => oval(880 + i * 48, 870 - i * 26, 54, 54, i % 2 ? "#E8C98F" : "#F0D8A6") ) +
      disc(1370, 860, 88, C.brass) +
      disc(1370, 860, 76, C.gold) +
      disc(1370, 860, 62, "#CFE4E6", 'opacity="0.9"') +
      marigold(210, 250, 60) +
      marigold(300, 190, 46, true) +
      marigold(1430, 210, 54),
  },
  {
    slug: "birthday-table",
    ...LAND,
    title: { en: "Birthday table with paper flags", bn: "রঙিন কাগজে সাজানো জন্মদিনের টেবিল" },
    eventType: "birthday",
    categories: ["decoration"],
    theme: "modern",
    featured: true,
    draw: () =>
      rect(0, 0, 1600, 1200, C.blush) +
      disc(800, 560, 430, C.rose, 'opacity="0.55"') +
      disc(800, 560, 340, C.cloth, 'opacity="0.7"') +
      times(2, (row) =>
        line(`M0 ${60 + row * 130}Q800 ${300 + row * 130} 1600 ${60 + row * 130}`, C.forest, 4) +
        times(15, (i) => {
          const t = (i + 0.5) / 15;
          const y = 60 + row * 130 + 240 * 2 * t * (1 - t);
          return shape(`M${t * 1600 - 38} ${y}H${t * 1600 + 38}L${t * 1600} ${y + 84}Z`, [C.gold, C.forest, C.red, C.marigold][(i + row) % 4]!);
        }),
      ) +
      times(5, (i) => line(`M${200 + (i % 3) * 60 - 60} 560Q${230 - i * 12} 760 210 900`, C.forest, 2)) +
      [[150, 470, C.gold], [245, 420, C.red], [110, 610, C.forest], [270, 570, C.marigold], [1350, 450, C.forest], [1450, 520, C.gold], [1330, 600, C.rose], [1470, 390, C.red]]
        .map(([x, y, c]) => oval(x as number, y as number, 58, 70, c as string) + oval((x as number) - 18, (y as number) - 24, 12, 18, "#fff", 'opacity="0.35"') + line(`M${x} ${(y as number) + 70}q14 110 -4 220`, C.forest, 2))
        .join("") +
      floor(900, 1600, 1200, C.forest) +
      shape("M120 900H1480V960Q1420 1010 1360 960Q1300 1010 1240 960Q1180 1010 1120 960Q1060 1010 1000 960Q940 1010 880 960Q820 1010 760 960Q700 1010 640 960Q580 1010 520 960Q460 1010 400 960Q340 1010 280 960Q220 1010 160 960L120 960Z", C.ivory) +
      rect(620, 730, 360, 170, C.ivory, 14) +
      rect(620, 730, 360, 40, C.gold, 14) +
      times(8, (i) => oval(642 + i * 45, 772, 23, 26, C.gold)) +
      rect(690, 590, 220, 140, "#fff", 12) +
      rect(690, 590, 220, 34, C.red, 12) +
      times(5, (i) => oval(712 + i * 44, 626, 22, 22, C.red)) +
      times(3, (i) => glow(740 + i * 60, 520, 60, 0.8) + rect(735 + i * 60, 540, 10, 50, C.forest) + shape(`M${740 + i * 60} 500q12 22 0 38q-12 -16 0 -38Z`, C.marigold)) +
      times(4, (i) => rect(230 + i * 84, 850, 60, 50, [C.red, C.gold, C.forest, C.marigold][i]!, 6) + oval(260 + i * 84, 846, 36, 26, C.blush) + disc(260 + i * 84, 822, 9, C.red)) +
      mocktail(1150, 902, 200, ["#F7C65B", "#E07A3A"], "#F0A02E", "b1") +
      mocktail(1270, 902, 200, ["#B9DB7A", "#5FA24F"], "#A7C24B", "b2") +
      mocktail(1390, 902, 200, ["#F2A3A0", "#C8434B"], "#E45F4C", "b3"),
  },
  {
    slug: "mocktail-citrus",
    ...PORTRAIT,
    title: { en: "Citrus mocktail", bn: "লেবুর মকটেল" },
    eventType: null,
    categories: ["mocktail-beverage"],
    theme: null,
    featured: true,
    draw: () =>
      rect(0, 0, 1200, 1600, C.forest) +
      glow(600, 760, 760, 0.55) +
      rosette(600, 720, 470, C.gold, 0.35) +
      floor(1330, 1200, 1600, C.night) +
      mocktail(600, 1400, 980, ["#F9D66B", "#5C9E54"], "#E7B93C", "c1") +
      citrus(250, 1440, 110, "#A7C24B") +
      citrus(990, 1460, 90, "#F0A02E") +
      leafAt(330, 1500, 170, -18) +
      leafAt(860, 1520, 150, 200),
  },
  {
    slug: "mocktail-counter",
    ...LAND,
    title: { en: "Mocktail counter", bn: "মকটেল কাউন্টার" },
    eventType: "birthday",
    categories: ["mocktail-beverage"],
    theme: "modern",
    featured: true,
    draw: () =>
      nightSky(1600, 1200) +
      times(3, (row) => rect(180, 230 + row * 190, 1240, 14, C.brass)) +
      times(33, (i) => {
        const x = 220 + (i % 11) * 116;
        const y = 230 + Math.floor(i / 11) * 190;
        // jars of fruit and syrup
        return rect(x - 36, y - 84, 72, 84, ["#7FA65B", "#C8434B", "#E9A33B", "#4E8791", "#A85B86"][(i * 7) % 5]!, 16, 'opacity="0.85"') + rect(x - 28, y - 98, 56, 16, C.gold, 5) + rect(x - 26, y - 70, 9, 48, "#fff", 5, 'opacity="0.3"');
      }) +
      glow(800, 520, 700, 0.35) +
      bulbs(0, 30, 1600, 30, 60, 13) +
      rect(0, 860, 1600, 340, C.wood) +
      rect(0, 840, 1600, 44, C.gold) +
      times(8, (i) => shape(archPath(110 + i * 198, 1170, 150, 240), "#6B4630")) +
      mocktail(360, 846, 360, ["#F9D66B", "#E07A3A"], "#F0A02E", "k1") +
      mocktail(580, 846, 360, ["#C4E08A", "#4C8F4F"], "#A7C24B", "k2") +
      mocktail(800, 846, 360, ["#F4ADA8", "#B8323F"], "#E45F4C", "k3") +
      mocktail(1020, 846, 360, ["#A8D8E0", "#3C7F93"], "#E7B93C", "k4") +
      mocktail(1240, 846, 360, ["#E3B6D9", "#7E3F75"], "#F0A02E", "k5"),
  },
  {
    slug: "engagement-tray",
    ...LAND,
    title: { en: "Ashirbad tray", bn: "আশীর্বাদের থালা" },
    eventType: "engagement",
    categories: ["flower-decoration", "decoration"],
    theme: "floral",
    draw: () =>
      rect(0, 0, 1600, 1200, C.cloth) +
      rosette(800, 600, 560, C.rose, 0.55) +
      flowerBank(-40, -40, 420, 330, 16, [C.rose, C.ivory, C.red], 5, 64) +
      flowerBank(1230, 900, 420, 330, 16, [C.rose, C.ivory, C.red], 17, 64) +
      plate(800, 600, 400) +
      times(26, (i) => leafAt(620, 700, 230, -120 + i * 3.4, i % 2 ? C.leaf : C.leafDark)) +
      rice(940, 700, 130) +
      bowl(900, 410, 90, C.red) +
      bowl(690, 400, 84, "#E8C766") +
      disc(1060, 540, 62, "none", `stroke="${C.gold}" stroke-width="22"`) +
      disc(1060, 540, 74, "none", `stroke="${C.brass}" stroke-width="4"`) +
      shape("M1060 440l32 30l-32 40l-32 -40Z", "#EAF6F7") +
      line("M1028 470H1092M1060 440L1048 470L1060 510L1072 470Z", "#8FB9BF", 3) +
      marigold(560, 540, 40) +
      marigold(640, 540, 34, true),
  },
  {
    slug: "annaprashan-plate",
    ...LAND,
    title: { en: "Annaprashan: the first rice", bn: "অন্নপ্রাশনের প্রথম ভাত" },
    eventType: "annaprashan",
    categories: ["catering", "decoration"],
    theme: "bengali-traditional",
    featured: true,
    draw: () =>
      rect(0, 0, 1600, 1200, "#E9D9A8") +
      times(12, (i) => line(`M${i * 140 + 20} 0V1200`, "#DFCB92", 30)) +
      rosette(800, 600, 540, C.ivory) +
      rosette(800, 600, 540, C.red, 0.35) +
      plate(800, 600, 340) +
      rice(800, 610, 150) +
      disc(800, 540, 40, C.marigold) +
      times(8, (i) => bowl(800 + Math.cos(i * 0.785) * 250, 600 + Math.sin(i * 0.785) * 250, 58, ["#8A4B1E", "#D9A23A", "#F3E7CF", "#B5471F", "#6E8F3C", "#E8C766", "#7B2F1B", "#F7EFDD"][i]!)) +
      lamp(210, 1090, 1.3) +
      lamp(1390, 1090, 1.3) +
      garland(0, 40, 800, 30, 110, 22) +
      garland(800, 30, 1600, 40, 110, 22) +
      flowerBank(90, 230, 130, 260, 6, [C.red, C.ivory], 41, 46) +
      flowerBank(1380, 230, 130, 260, 6, [C.red, C.ivory], 43, 46),
  },
  {
    slug: "corporate-stage",
    ...LAND,
    title: { en: "Company evening: stage and sound", bn: "কর্পোরেট সন্ধ্যা: মঞ্চ ও সাউন্ড" },
    eventType: "corporate",
    categories: ["dj-sound", "lighting"],
    theme: "modern",
    featured: true,
    draw: () =>
      rect(0, 0, 1600, 1200, C.night) +
      times(6, (i) => shape(`M${220 + i * 232} 120L${40 + i * 210} 940H${330 + i * 210}Z`, ["#D6B36A", "#4E8791", "#FAF8F2"][i % 3]!, 'opacity="0.16"')) +
      rect(80, 90, 1440, 34, C.brass) +
      times(24, (i) => line(`M${90 + i * 60} 92L${120 + i * 60} 122L${150 + i * 60} 92`, C.gold, 5)) +
      rect(80, 90, 26, 850, C.brass) +
      rect(1494, 90, 26, 850, C.brass) +
      times(6, (i) => rect(200 + i * 232, 122, 44, 54, "#222", 8) + glow(222 + i * 232, 186, 90, 0.8)) +
      rect(430, 270, 740, 430, C.forest, 10, `stroke="${C.gold}" stroke-width="8"`) +
      line(petalRing(800, 485, 12, 40, 130, 0, 0.3) + circle(800, 485, 150), C.gold, 5) +
      rect(140, 880, 1320, 120, "#1B2A27") +
      rect(140, 880, 1320, 18, C.gold) +
      [220, 1240].map((x) => rect(x, 560, 140, 320, "#161C1B", 12) + disc(x + 70, 650, 44, "#2C3634") + disc(x + 70, 650, 18, C.gold) + disc(x + 70, 780, 58, "#2C3634") + disc(x + 70, 780, 24, C.gold)).join("") +
      shape("M730 880L745 730H855L870 880Z", C.wood) +
      line("M800 730V680L826 654", C.cloth, 7) +
      times(9, (i) => chair(130 + i * 168, 1190, 1.1, C.brass, C.cloth)),
  },
  {
    slug: "flower-wall",
    ...PORTRAIT,
    title: { en: "Flower wall", bn: "ফুলের দেয়াল" },
    eventType: "engagement",
    categories: ["flower-decoration"],
    theme: "floral",
    draw: () =>
      rect(0, 0, 1200, 1600, C.leafDark) +
      flowerBank(-40, -40, 1280, 1180, 150, [C.ivory, C.blush, C.rose, "#C8635F", C.cloth], 77, 66) +
      shape(archPath(600, 1420, 620, 880), C.ivory) +
      line(archPath(600, 1420, 580, 840), C.gold, 6) +
      rosette(600, 900, 170, C.gold, 0.8) +
      floor(1400, 1200, 1600, C.shade) +
      rect(430, 1290, 340, 60, C.ivory, 26) +
      rect(430, 1190, 340, 120, C.blush, 40) +
      rect(456, 1350, 16, 90, C.gold) +
      rect(728, 1350, 16, 90, C.gold) +
      flowerBank(60, 1330, 260, 90, 12, [C.rose, C.ivory], 3, 52) +
      flowerBank(880, 1330, 260, 90, 12, [C.rose, C.ivory], 9, 52),
  },
  {
    slug: "courtyard-lanterns",
    ...LAND,
    title: { en: "Courtyard with lanterns", bn: "লণ্ঠনের আলোয় উঠোন" },
    eventType: "wedding",
    categories: ["lighting", "tent-furniture"],
    theme: "rustic",
    draw: () =>
      rect(0, 0, 1600, 1200, C.sky) +
      rect(0, 0, 1600, 860, "url(#dusk)") +
      disc(1310, 230, 62, "#FBEFCF") +
      rect(80, 420, 1440, 440, C.clay) +
      times(5, (i) => shape(archPath(240 + i * 280, 860, 190, 330), "#7E3F28") + shape(archPath(240 + i * 280, 860, 150, 285), "#F2C878", 'opacity="0.75"')) +
      rect(60, 396, 1480, 40, "#9A5233") +
      floor(860, 1600, 1200, C.jute) +
      times(7, (i) => line(`M0 ${900 + i * 46}H1600`, "#BA9A66", 5)) +
      `<g transform="translate(800 1030) scale(1 0.34)">${rosette(0, 0, 360, C.ivory)}</g>` +
      bulbs(0, 150, 800, 210, 80, 8) +
      bulbs(800, 210, 1600, 120, 80, 8) +
      times(6, (i) => {
        const x = 150 + i * 260;
        const y = 330 + (i % 2) * 90;
        return line(`M${x} 180V${y}`, C.night, 4) + glow(x, y + 56, 150, 0.85) + shape(`M${x - 34} ${y}H${x + 34}L${x + 46} ${y + 28}V${y + 88}L${x + 34} ${y + 112}H${x - 34}L${x - 46} ${y + 88}V${y + 28}Z`, C.brass) + rect(x - 30, y + 24, 60, 66, "#FFE2A0", 8);
      }) +
      [260, 1340].map((x) => disc(x, 960, 64, "#8F4A2E") + rect(x - 40, 880, 80, 34, "#8F4A2E", 10) + times(7, (i) => line(`M${x - 24 + i * 8} 884q${(i - 3) * 16} -70 ${(i - 3) * 30} -150`, C.leaf, 6))).join(""),
  },
  {
    slug: "minimal-table",
    ...PORTRAIT,
    title: { en: "One table, one branch", bn: "একটি টেবিল, একটি ডাল" },
    eventType: "reception",
    categories: ["decoration", "tent-furniture"],
    theme: "minimal",
    draw: () =>
      rect(0, 0, 1200, 1600, "#E7E4DA") +
      shape("M0 0H620L260 1130H0Z", C.ivory, 'opacity="0.65"') +
      floor(1130, 1200, 1600, "#D5D0C2") +
      shadow(610, 1420, 430, 40, 0.22) +
      rect(270, 940, 30, 470, "#8C6B4C") +
      rect(900, 940, 30, 470, "#8C6B4C") +
      rect(190, 900, 820, 44, "#A9835D", 8) +
      shape("M540 900Q500 760 560 700H640Q700 760 660 900Z", C.forest) +
      line("M600 700Q600 460 760 280M640 480Q720 440 770 450M612 580Q520 520 470 430", C.wood, 9) +
      [[760, 280, -50], [700, 350, -10], [690, 370, -120], [770, 450, 10], [470, 430, -130], [530, 500, 160], [560, 540, -90], [650, 420, 190]].map(([x, y, a]) => leafAt(x!, y!, 92, a!, C.leaf)).join("") +
      [[790, 250], [720, 320], [800, 470], [450, 400]].map(([x, y]) => flower(x!, y!, 34, "#fff")).join("") +
      oval(330, 900, 92, 16, "#fff") +
      oval(850, 900, 92, 16, "#fff") +
      rect(820, 760, 60, 130, "#fff", 10, 'opacity="0.55"'),
  },
  {
    slug: "live-counter",
    ...LAND,
    title: { en: "Live fuchka counter", bn: "ফুচকার লাইভ কাউন্টার" },
    eventType: "wedding",
    categories: ["catering", "hospitality-staff"],
    theme: "rustic",
    draw: () =>
      nightSky(1600, 1200) +
      glow(800, 520, 700, 0.45) +
      times(12, (i) => shape(`M${200 + i * 100} 150H${300 + i * 100}V300Q${250 + i * 100} 350 ${200 + i * 100} 300Z`, i % 2 ? C.ivory : C.red)) +
      rect(190, 132, 1220, 26, C.gold) +
      rect(214, 158, 20, 720, C.brass) +
      rect(1366, 158, 20, 720, C.brass) +
      floor(1120, 1600, 1200, C.night) +
      rect(150, 830, 1300, 300, C.wood) +
      rect(130, 800, 1340, 44, C.gold) +
      garland(160, 860, 800, 860, 60, 17) +
      garland(800, 860, 1440, 860, 60, 17) +
      shape("M260 800Q290 640 480 640T700 800Z", C.red) +
      line("M262 796Q292 640 480 640T698 796", C.gold, 8) +
      times(44, (i) => {
        const row = Math.floor(i / 11);
        return oval(310 + (i % 11) * 34 + row * 10, 792 - row * 34, 27, 24, i % 2 ? "#E0B163" : "#EBC47E", `stroke="#B98534" stroke-width="3"`);
      }) +
      [820, 990].map((x, i) => shape(`M${x - 74} 720H${x + 74}Q${x + 66} 800 ${x} 802Q${x - 66} 800 ${x - 74} 720Z`, C.brass) + oval(x, 720, 74, 20, i ? "#6E8F3C" : "#8A4B1E")).join("") +
      times(5, (i) => oval(1120 + i * 62, 790, 40, 12, C.cloth) + oval(1120 + i * 62, 780, 22, 18, "#E0B163")) +
      times(4, (i) => citrus(1130 + i * 74, 720, 26, "#A7C24B")) +
      bulbs(190, 340, 1410, 340, 60, 10),
  },
];

/** The whole drawing, with the shared gradients, before the label is added. */
export function sceneSvg(scene: SampleScene, label: string): string {
  const { width: w, height: h } = scene;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
<radialGradient id="glow"><stop offset="0" stop-color="#FFE2A0" stop-opacity="0.95"/><stop offset="0.35" stop-color="#F2C36B" stop-opacity="0.4"/><stop offset="1" stop-color="#F2C36B" stop-opacity="0"/></radialGradient>
<linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#08211B"/><stop offset="1" stop-color="#1C5444"/></linearGradient>
<linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1C3A4C"/><stop offset="1" stop-color="#D98F5E"/></linearGradient>
<linearGradient id="drape" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2C878"/><stop offset="1" stop-color="#C9803A"/></linearGradient>
<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>
</defs>
${scene.draw()}
${label}
</svg>`;
}
