import * as THREE from "three";
import type { EventTypeKey } from "@/components/brand/illustrations/event-types";
import { archOutline, ball, box, COLOURS, disc, type Flower, hang, hoop, type Kit, lathe, type Model, type Part, rod, slab, tube, turned, type V3 } from "./kit";
import { dome } from "./service-models";

/* The mandap in the middle of the stage, and one object for each kind of event. */

const TAU = Math.PI * 2;

function garland(points: readonly V3[], size: number): Flower[] {
  return points.map((at) => ({ at, size }));
}

/**
 * The roof of an old Bengali temple: four curved sides whose eaves bend down to the corners.
 * `w` is half its width.
 */
function chala(w: number, height: number, droop: number, thickness: number): THREE.BufferGeometry {
  const n = 36;
  const top = (u: number, v: number) => {
    const m = Math.max(Math.abs(u), Math.abs(v));
    const corner = m === 0 ? 0 : Math.min(Math.abs(u), Math.abs(v)) / m;
    return height * (1 - m ** 1.7) - droop * m ** 2 * corner ** 2.2;
  };
  const g = new THREE.BoxGeometry(2, 1, 2, n, 1, n);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [p.getX(i), p.getZ(i)];
    p.setXYZ(i, u * w, top(u, v) - (p.getY(i) > 0 ? 0 : thickness), v * w);
  }
  g.computeVertexNormals();
  return g;
}

const light = (hex: string) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l;

/** Which colour of a theme goes where: the lightest on the pillars, the first other one on the roof, the rest are flowers. */
function look(palette: readonly string[]) {
  const pillars = [...palette].sort((a, b) => light(b) - light(a))[0] ?? COLOURS.ivory;
  const others = palette.filter((c) => c !== pillars);
  const roof = others[0] ?? COLOURS.alta;
  const blooms = [...others.slice(1), pillars].filter((c) => light(c) > 0.2);
  return { pillars, roof, blooms };
}

/** The mandap in its red and marigold, or in the colours of a theme; `wear` changes them. */
export function mandap(kit: Kit, palette?: readonly string[]): Model & { wear: (palette: readonly string[]) => void } {
  const m = kit.build();
  const first = palette ? look(palette) : null;
  const ivory = first ? kit.own(kit.mat.ivory.clone()) : kit.mat.ivory;
  const alta = first ? kit.own(kit.mat.alta.clone()) : kit.mat.alta;
  const W = 1.75;
  // Two steps
  m.add(ivory, box(4.6, 0.2, 4.6, 0.05), [0, 0.1, 0]).add("gold", box(4.62, 0.03, 4.62, 0.01), [0, 0.15, 0]).add(alta, box(4.1, 0.2, 4.1, 0.05), [0, 0.3, 0]).add("gold", box(4.12, 0.03, 4.12, 0.01), [0, 0.35, 0]);
  const flowers: Flower[] = [];
  const corners: [number, number][] = [[-W, -W], [W, -W], [W, W], [-W, W]];
  for (const [x, z] of corners) {
    m.add(ivory, lathe([[0, 0.4], [0.24, 0.4], [0.24, 0.56], [0.17, 0.62], [0.13, 0.72], [0.12, 1.6], [0.12, 2.6], [0.13, 2.95], [0.18, 3.05], [0.24, 3.12], [0.24, 3.26], [0, 3.26]], 28), [x, 0, z]);
    for (const y of [0.6, 0.74, 2.9, 3.08]) m.add("gold", hoop(y > 3 || y < 0.7 ? 0.2 : 0.145, 0.02), [x, y, z], [Math.PI / 2, 0, 0]);
    // Marigolds wound around the pillar
    for (let i = 0; i < 46; i++) {
      const k = i / 45;
      flowers.push({ at: [x + Math.cos(k * 19) * 0.17, 0.85 + k * 1.95, z + Math.sin(k * 19) * 0.17], size: 0.066 });
    }
  }
  m.add(ivory, box(4.1, 0.2, 0.26, 0.04), [0, 3.32, -W]).add(ivory, box(4.1, 0.2, 0.26, 0.04), [0, 3.32, W]).add(ivory, box(0.26, 0.2, 4.1, 0.04), [-W, 3.32, 0]).add(ivory, box(0.26, 0.2, 4.1, 0.04), [W, 3.32, 0]);
  m.add(alta, chala(2.55, 1.15, 0.62, 0.1), [0, 3.62, 0]).add("gold", chala(2.62, 1.1, 0.64, 0.05), [0, 3.54, 0]);
  m.add(ivory, chala(1.25, 0.95, 0.34, 0.08), [0, 4.62, 0]).add("gold", chala(1.31, 0.92, 0.35, 0.05), [0, 4.57, 0]).add(alta, box(1.3, 0.5, 1.3, 0.03), [0, 4.45, 0]);
  m.add("gold", lathe([[0, 0], [0.13, 0], [0.16, 0.08], [0.06, 0.16], [0.13, 0.28], [0.05, 0.4], [0.07, 0.46], [0.02, 0.6], [0, 0.72]]), [0, 5.52, 0]);
  // Swags between the pillars and strings hanging from them
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i]!;
    const [bx, bz] = corners[(i + 1) % 4]!;
    flowers.push(...garland(hang([ax, 3.18, az], [bx, 3.18, bz], 0.36, 34), 0.085));
    for (let j = 1; j < 8; j++) {
      const k = j / 8;
      const long = 0.42 + Math.abs(k - 0.5) * 1.3;
      const x = ax + (bx - ax) * k;
      const z = az + (bz - az) * k;
      for (let n = 0; n < long / 0.105; n++) flowers.push({ at: [x, 3.12 - n * 0.105, z], size: 0.05, colour: !first && n % 4 === 3 ? COLOURS.alta : undefined });
    }
  }
  const blooms = kit.flowers(flowers, first?.blooms);
  m.put(blooms);
  // Two low seats, a lamp and a kalash inside
  for (const x of [-0.5, 0.5]) m.add("wood", box(0.72, 0.12, 0.62, 0.04), [x, 0.5, -0.45]).add(x < 0 ? "velvet" : "saffron", box(0.66, 0.12, 0.56, 0.05), [x, 0.6, -0.45]);
  for (const x of [-1.15, 1.15]) {
    m.add("gold", lathe([[0, 0], [0.12, 0], [0.24, 0.12], [0.26, 0.24], [0.14, 0.36], [0.18, 0.42], [0.13, 0.4]]), [x, 0.4, 0.95]).add("leaf", ball(0.13), [x, 0.93, 0.95], [0, 0, 0], [1, 1.15, 1]);
    m.around(5, (a) => m.add("leaf", ball(0.1, 8), [x + Math.cos(a) * 0.17, 0.86, 0.95 + Math.sin(a) * 0.17], [0, -a, 0.7], [1.7, 0.12, 0.6]));
  }
  const lamp = m.sub([0, 3.3, 0]);
  lamp.add("gold", rod(0.014, 0.7), [0, -0.35, 0]).add("gold", hoop(0.46, 0.024), [0, -0.72, 0], [Math.PI / 2, 0, 0]).add("gold", hoop(0.26, 0.02), [0, -0.52, 0], [Math.PI / 2, 0, 0]).add("gold", ball(0.08), [0, -0.86, 0]);
  lamp.around(8, (a) => lamp.add("bulb", ball(0.055, 10), [Math.cos(a) * 0.46, -0.66, Math.sin(a) * 0.46], [0, 0, 0], [0.8, 1.4, 0.8]).add("gold", tube([[0, -0.4, 0], [Math.cos(a) * 0.3, -0.52, Math.sin(a) * 0.3], [Math.cos(a) * 0.46, -0.72, Math.sin(a) * 0.46]], 0.009, 8)));
  const light = kit.glow(3.6, "#FFBE5C", 0.6);
  light.position.y = -0.66;
  lamp.put(light);
  const wear = (next: readonly string[]) => {
    const { pillars, roof, blooms: colours } = look(next);
    ivory.color.set(pillars);
    alta.color.set(roof);
    const c = new THREE.Color();
    for (let i = 0; i < blooms.count; i++) blooms.setColorAt(i, c.set(colours[(i * 7) % colours.length] ?? COLOURS.marigold));
    if (blooms.instanceColor) blooms.instanceColor.needsUpdate = true;
  };
  if (palette) wear(palette);
  return {
    wear,
    group: m.done(),
    tick(time) {
      lamp.group.rotation.set(Math.sin(time * 0.9) * 0.03, time * 0.2, Math.sin(time * 1.2) * 0.03);
      light.material.opacity = 0.55 + Math.sin(time * 3.1) * 0.05;
    },
  };
}

/** The topor, the tall white headdress of a Bengali groom, with a garland around its foot. */
function wedding(kit: Kit): Model {
  const m = kit.build();
  m.add("velvet", box(1.6, 0.26, 1.6, 0.12), [0, 0.13, 0]);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.add("gold", ball(0.07), [x * 0.78, 0.13, z * 0.78]);
  const hat = m.sub([0, 0.26, 0]);
  const tiers: [number, number][] = [[0.52, 0], [0.56, 0.08], [0.5, 0.34], [0.54, 0.36], [0.44, 0.68], [0.48, 0.7], [0.35, 1.04], [0.39, 1.06], [0.24, 1.42], [0.28, 1.44], [0.1, 1.82], [0, 1.9]];
  hat.add("ivory", lathe(tiers, 56));
  for (const [r, y] of [[0.555, 0.06], [0.535, 0.36], [0.475, 0.7], [0.385, 1.06], [0.275, 1.44]] as const) {
    hat.add("gold", hoop(r, 0.018), [0, y, 0], [Math.PI / 2, 0, 0]);
    const n = Math.round(r * 34);
    hat.around(n, (a) => hat.add(Math.round(a * 100) % 2 ? "gold" : "alta", ball(0.026, 8), [Math.cos(a) * r * 0.97, y - 0.09, Math.sin(a) * r * 0.97]));
  }
  // Fretwork of cut pith: rows of petals pointing up
  for (const [r, y, n, s] of [[0.52, 0.2, 18, 0.1], [0.46, 0.53, 16, 0.09], [0.38, 0.88, 13, 0.08], [0.28, 1.24, 10, 0.07]] as const) hat.around(n, (a) => hat.add("paper", ball(s, 8), [Math.cos(a) * r, y, Math.sin(a) * r], [0, -a, -0.16], [0.22, 1.15, 0.6]));
  for (const s of [-1, 1]) {
    // A pith flower on each side with strings of beads falling from it
    hat.around(9, (a) => hat.add("paper", ball(0.085, 10), [s * 0.53, 0.42 + Math.sin(a) * 0.11, Math.cos(a) * 0.11], [-a, 0, 0], [0.3, 0.55, 1.15])).add("gold", ball(0.055), [s * 0.57, 0.42, 0]);
    for (const z of [-0.08, 0, 0.08]) for (let i = 0; i < 6; i++) hat.add(i === 5 ? "alta" : i % 2 ? "gold" : "paper", ball(i === 5 ? 0.036 : 0.024, 8), [s * (0.6 + i * 0.012), 0.27 - i * 0.055, z * (1 + i * 0.12)]);
  }
  hat.add("alta", ball(0.09), [0, 1.98, 0]).add("gold", hoop(0.07, 0.018), [0, 1.9, 0], [Math.PI / 2, 0, 0]);
  m.flowers(Array.from({ length: 34 }, (_, i) => ({ at: [Math.cos((i / 34) * TAU) * 0.7, 0.32, Math.sin((i / 34) * TAU) * 0.7] as V3, size: 0.075, colour: i % 6 ? undefined : "#FFF5E6" })));
  return {
    group: m.done(),
    tick(time, on) {
      hat.group.rotation.y = time * 0.35;
      hat.group.position.y = 0.26 + on * (0.1 + Math.sin(time * 1.5) * 0.04);
    },
  };
}

/** The couple's seat on the reception stage. */
function reception(kit: Kit): Model {
  const m = kit.build();
  m.add("ivory", box(2.5, 0.14, 1.3, 0.05), [0, 0.07, 0]).add("gold", box(2.52, 0.025, 1.32, 0.01), [0, 0.09, 0]);
  const back = Array.from({ length: 33 }, (_, i) => {
    const k = i / 32;
    return [0.98 - k * 1.96, 1.18 + Math.sin(k * Math.PI) * 0.36 + Math.abs(Math.sin(k * Math.PI * 3)) * 0.12] as [number, number];
  });
  m.add("gold", slab([[1.0, 0.5], ...back.map(([x, y]) => [x * 1.05, y + 0.07] as [number, number]), [-1.0, 0.5]], 0.12, 0.04, false), [0, 0, -0.36]);
  m.add("velvet", slab([[0.92, 0.55], ...back.map(([x, y]) => [x * 0.95, y - 0.03] as [number, number]), [-0.92, 0.55]], 0.16, 0.05, false), [0, 0, -0.31]);
  for (let i = 0; i < 11; i++) m.add("gold", ball(0.026, 10), [(i / 10 - 0.5) * 1.5, 0.86 + (i % 2) * 0.24, -0.17]);
  m.add("velvet", box(1.86, 0.26, 0.74, 0.11), [0, 0.56, 0.03]).add("gold", box(1.96, 0.1, 0.78, 0.04), [0, 0.4, 0.02]);
  for (const x of [-1, 1]) {
    m.add("velvet", rod(0.13, 0.72), [x * 0.98, 0.78, 0.02], [Math.PI / 2, 0, 0]).add("gold", hoop(0.12, 0.028), [x * 0.98, 0.78, 0.39]).add("gold", ball(0.05), [x * 0.98, 0.78, 0.39]).add("gold", box(0.09, 0.42, 0.66, 0.03), [x * 0.98, 0.56, 0.02]);
    for (const z of [-0.28, 0.32]) m.add("gold", lathe([[0, 0], [0.04, 0], [0.09, 0.12], [0.05, 0.22]]), [x * 0.86, 0.14, z]);
    m.add(x < 0 ? "saffron" : "ivory", box(0.4, 0.4, 0.16, 0.08), [x * 0.55, 0.86, -0.06], [-0.3, x * -0.25, x * 0.12]);
    m.add("gold", lathe([[0, 0], [0.14, 0], [0.05, 0.08], [0.04, 0.7], [0.15, 0.82], [0.16, 0.9]]), [x * 1.42, 0, 0.2]).flowers(dome(16, 0.2, 0.085, 0.96).map((f) => ({ ...f, at: [f.at[0] + x * 1.42, f.at[1], f.at[2] + 0.2] as V3 })), [COLOURS.rose, "#FFF1DE", COLOURS.alta]);
  }
  return { group: m.done() };
}

function balloon(m: Part, colour: "alta" | "saffron" | "rose" | "forest" | "ivory", r: number) {
  m.add(colour, turned([[0, -r * 1.22], [r * 0.18, -r * 1.1], [r * 0.62, -r * 0.7], [r * 0.95, -r * 0.1], [r, r * 0.25], [r * 0.82, r * 0.72], [r * 0.45, r * 0.98], [0, r * 1.05]], 32)).add(colour, new THREE.ConeGeometry(r * 0.12, r * 0.14, 12), [0, -r * 1.26, 0]);
  m.add("cloth", tube([[0, -r * 1.3, 0], [0.04, -r * 1.3 - 0.4, 0.02], [-0.03, -r * 1.3 - 0.8, 0]], 0.006, 12));
}

function birthday(kit: Kit): Model {
  const m = kit.build();
  m.add("gold", lathe([[0, 0], [0.5, 0], [0.46, 0.05], [0.09, 0.1], [0.08, 0.3], [0.8, 0.36], [0.84, 0.4], [0, 0.4]], 56));
  const tier = (r: number, y: number, h: number, colour: "ivory" | "rose" | "saffron") => {
    m.add(colour, lathe([[0, y], [r, y], [r, y + h - 0.06], [r - 0.06, y + h], [0, y + h]], 64));
    const n = Math.round(r * 24);
    m.around(n, (a) => m.add("paper", ball(0.055, 10), [Math.cos(a) * r, y + 0.03, Math.sin(a) * r]));
    m.around(n * 2, (a, i) => m.add(colour === "ivory" ? "rose" : "ivory", ball(0.036, 8), [Math.cos(a) * r * 0.985, y + h - 0.05 - (i % 4 === 0 ? 0.13 : i % 2 ? 0.05 : 0.09), Math.sin(a) * r * 0.985], [0, 0, 0], [1, 1.9, 1]));
  };
  tier(0.68, 0.4, 0.42, "ivory");
  tier(0.48, 0.82, 0.36, "rose");
  tier(0.29, 1.18, 0.3, "ivory");
  const flames = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * TAU;
    const at: V3 = [Math.cos(a) * 0.17, 1.48, Math.sin(a) * 0.17];
    m.add(i % 2 ? "alta" : "saffron", rod(0.017, 0.2), [at[0], 1.57, at[2]]);
    const f = m.sub([at[0], 1.69, at[2]]);
    f.add("flame", lathe([[0, 0], [0.024, 0.025], [0.02, 0.06], [0, 0.11]], 12));
    const g = kit.glow(0.45);
    g.position.y = 0.05;
    f.put(g);
    return f.group;
  });
  const balloons = ([["alta", 0.3, -1.15, 1.95, -0.35], ["saffron", 0.27, -0.82, 2.4, -0.55], ["forest", 0.29, 1.12, 2.05, -0.4], ["rose", 0.26, 0.8, 2.5, -0.6], ["ivory", 0.24, 1.3, 1.5, -0.2]] as const).map(([c, r, x, y, z]) => {
    const b = m.sub([x, y, z]);
    balloon(b, c, r);
    return { g: b.group, x, y };
  });
  return {
    group: m.done(),
    tick(time, on) {
      flames.forEach((f, i) => f.scale.set(1, 0.9 + Math.sin(time * 9 + i * 2) * 0.16, 1));
      balloons.forEach(({ g, x, y }, i) => {
        g.position.set(x + Math.sin(time * 0.8 + i) * 0.05, y - 0.35 + on * 0.35 + Math.sin(time * 1.1 + i * 1.3) * 0.06, g.position.z);
        g.rotation.z = Math.sin(time * 0.9 + i) * 0.08;
      });
    },
  };
}

function engagement(kit: Kit): Model {
  const m = kit.build();
  // An open box of forest velvet
  m.add("forest", box(1.5, 0.5, 1.2, 0.1), [0, 0.25, 0]).add("gold", box(1.52, 0.04, 1.22, 0.015), [0, 0.47, 0]).add("cloth", box(1.32, 0.12, 1.02, 0.05), [0, 0.5, 0]);
  m.add("forest", box(1.5, 0.34, 1.2, 0.1), [0, 0.98, -0.82], [-1.25, 0, 0]).add("cloth", box(1.3, 0.05, 1.0, 0.02), [0, 1.03, -0.655], [-1.25, 0, 0]);
  const ring = m.sub([0, 1.14, 0.05]);
  ring.add("gold", hoop(0.48, 0.062, TAU, 88));
  for (let i = 0; i < 6; i++) ring.add("gold", rod(0.016, 0.26), [Math.cos((i / 6) * TAU) * 0.15, 0.6, Math.sin((i / 6) * TAU) * 0.15], [Math.sin((i / 6) * TAU) * 0.6, 0, -Math.cos((i / 6) * TAU) * 0.6]);
  ring.add("gem", lathe([[0, 0.5], [0.25, 0.7], [0.25, 0.72], [0.16, 0.8], [0, 0.8]], 10));
  for (let i = -4; i <= 4; i++) if (i) ring.add("gem", new THREE.OctahedronGeometry(0.042), [Math.sin(i * 0.17) * 0.53, Math.cos(i * 0.17) * 0.53, 0]);
  const glint = kit.glow(1.2, "#FFFFFF", 0.4);
  glint.position.set(0.1, 0.76, 0.12);
  ring.put(glint);
  m.flowers(dome(26, 0.3, 0.09, 0).map((f) => ({ ...f, at: [f.at[0] + 0.98, f.at[1] + 0.04, f.at[2] + 0.42] as V3 })), [COLOURS.rose, "#FFF1DE", "#F2A7BC"]);
  return {
    group: m.done(),
    tick(time, on) {
      ring.group.rotation.y = time * 0.6;
      ring.group.position.y = 1.1 + on * (0.08 + Math.sin(time * 1.4) * 0.03);
      glint.material.opacity = 0.12 + Math.max(0, Math.sin(time * 1.2)) ** 8 * 0.8;
    },
  };
}

function annaprashan(kit: Kit): Model {
  const m = kit.build();
  m.add("wood", box(2.2, 0.16, 1.6, 0.06), [0, 0.08, 0]);
  m.add("brass", lathe([[0, 0.16], [0.86, 0.16], [0.98, 0.24], [1.0, 0.3], [0.96, 0.3], [0.84, 0.2], [0, 0.2]], 64)).add("gold", hoop(0.98, 0.018), [0, 0.3, 0], [Math.PI / 2, 0, 0]);
  const bowl: [number, number][] = [[0, 0], [0.2, 0], [0.22, 0.04], [0.36, 0.18], [0.42, 0.38], [0.44, 0.4], [0.41, 0.4], [0.35, 0.2], [0, 0.06]];
  m.add("silver", turned(bowl, 56), [0, 0.2, 0.08]).add("cloth", lathe([[0, 0.36], [0.2, 0.355], [0.4, 0.33]], 40), [0, 0.2, 0.08]);
  m.around(6, (a) => m.add("wood", ball(0.03, 8), [Math.cos(a) * 0.17, 0.57, 0.08 + Math.sin(a) * 0.17], [0, a, 0], [1.6, 0.6, 0.9])).add("alta", ball(0.035, 8), [0, 0.575, 0.08]);
  const foods = ["saffron", "alta", "leaf", "marigold", "ivory"] as const;
  foods.forEach((food, i) => {
    const a = Math.PI * (1.08 + (i / 4) * 0.84);
    const at: V3 = [Math.cos(a) * 0.68, 0.2, 0.06 + Math.sin(a) * 0.68];
    m.add("brass", turned(bowl, 32), at, [0, 0, 0], 0.45).add(food, ball(0.15, 16), [at[0], at[1] + 0.13, at[2]], [0, 0, 0], [1, 0.42, 1]);
  });
  const spoon = m.sub([0.12, 0.62, 0.12]);
  spoon.add("silver", ball(0.13, 20), [0, 0, 0], [0, 0, 0], [1, 0.28, 0.72]).add("cloth", ball(0.1, 14), [0, 0.025, 0], [0, 0, 0], [1, 0.32, 0.72]).add("silver", tube([[0.1, 0.02, 0], [0.32, 0.14, 0], [0.72, 0.2, 0]], 0.022));
  // The little paper crown of the first rice
  m.add("ivory", lathe([[0.24, 0], [0.25, 0.04], [0.16, 0.32], [0.18, 0.34], [0.06, 0.62], [0, 0.66]], 32), [-0.78, 0.16, 0.52]).add("gold", hoop(0.25, 0.016), [-0.78, 0.2, 0.52], [Math.PI / 2, 0, 0]).add("gold", hoop(0.175, 0.013), [-0.78, 0.5, 0.52], [Math.PI / 2, 0, 0]).add("alta", ball(0.05), [-0.78, 0.85, 0.52]);
  m.add("brass", lathe([[0, 0], [0.18, 0], [0.05, 0.06], [0.05, 0.3], [0.2, 0.38], [0.22, 0.44], [0.12, 0.42]]), [0.82, 0.16, 0.5]);
  const flame = m.sub([0.82, 0.58, 0.5]);
  flame.add("flame", lathe([[0, 0], [0.05, 0.05], [0.04, 0.13], [0, 0.24]], 14));
  const g = kit.glow(1.2);
  g.position.y = 0.1;
  flame.put(g);
  return {
    group: m.done(),
    tick(time, on) {
      spoon.group.position.y = 0.62 + on * (0.26 + Math.sin(time * 1.4) * 0.05);
      spoon.group.rotation.z = on * 0.1;
      flame.group.scale.set(1, 0.92 + Math.sin(time * 8) * 0.12, 1);
    },
  };
}

function corporate(kit: Kit): Model {
  const m = kit.build();
  m.add("black", box(3.0, 0.14, 1.5, 0.05), [0, 0.07, 0]).add("gold", box(3.02, 0.025, 1.52, 0.01), [0, 0.09, 0]);
  m.add("black", box(2.5, 1.45, 0.08, 0.04), [0.1, 1.22, -0.5]).add("forest", box(2.38, 1.33, 0.02, 0.01), [0.1, 1.22, -0.45]);
  for (const x of [-0.85, 1.05]) m.add("silver", rod(0.03, 0.5), [x, 0.36, -0.5]);
  // On the screen: a gold ring of petals, no words and no numbers
  m.add("gold", hoop(0.34, 0.012), [0.35, 1.24, -0.43]);
  m.around(12, (a) => m.add("gold", ball(0.05, 8), [0.35 + Math.cos(a) * 0.44, 1.24 + Math.sin(a) * 0.44, -0.43], [0, 0, a], [1.6, 0.5, 0.12]));
  m.add("wood", slab([[-0.36, 0], [0.36, 0], [0.44, 0.95], [-0.44, 0.95]], 0.42, 0.03, false), [-0.75, 0.14, 0.2]).add("gold", box(0.5, 0.5, 0.02, 0.01), [-0.75, 0.62, 0.46]).add("forest", box(0.46, 0.46, 0.03, 0.01), [-0.75, 0.62, 0.46]);
  m.add("black", box(0.98, 0.06, 0.62, 0.02), [-0.75, 1.13, 0.2], [0.22, 0, 0]);
  const mic = m.sub([-0.75, 1.15, 0.25]);
  mic.add("silver", tube([[0, 0, 0], [0, 0.22, 0.02], [0, 0.36, 0.12]], 0.016)).add("rubber", ball(0.07, 16), [0, 0.4, 0.16], [0.7, 0, 0], [1, 1.35, 1]).add("gold", hoop(0.055, 0.012), [0, 0.36, 0.12], [0.9, 0, 0]);
  const spots = [-0.5, 0.35, 1.2].map((x) => {
    m.add("black", disc(0.07, 0.14), [x, 2.02, -0.3], [0.7, 0, 0]);
    const g = kit.glow(0.7, "#FFE3AE", 0.5);
    g.position.set(x, 1.95, -0.22);
    m.put(g);
    return g;
  });
  for (const x of [0.45, 1.05]) m.add("alta", box(0.4, 0.08, 0.38, 0.035), [x, 0.52, 0.34]).add("alta", box(0.4, 0.42, 0.07, 0.03), [x, 0.78, 0.17], [-0.12, 0, 0]).add("gold", rod(0.02, 0.36), [x, 0.32, 0.34]).add("gold", disc(0.15, 0.025), [x, 0.15, 0.34]);
  return {
    group: m.done(),
    tick(time, on) {
      spots.forEach((g, i) => (g.material.opacity = 0.3 + on * (0.4 + 0.2 * Math.sin(time * 1.6 + i * 1.4))));
      mic.group.rotation.y = Math.sin(time * 0.8) * 0.2 * on;
    },
  };
}

export const EVENT_MODELS: Record<EventTypeKey, (kit: Kit) => Model> = { wedding, reception, birthday, engagement, annaprashan, corporate };

/** The niche an event stands in: an arch of its own colour with a gold edge. */
export const EVENT_COLOURS: Record<EventTypeKey, string> = {
  wedding: "#8E1E27",
  reception: "#1F6A52",
  birthday: "#C96A12",
  engagement: "#A33A5C",
  annaprashan: "#B98A1E",
  corporate: "#1D5570",
};

export function niche(kit: Kit, colour: string): THREE.Group {
  const m = kit.build();
  const wall = kit.own(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.85 }));
  m.add(wall, slab(archOutline(3.7, 4.0), 0.12, 0.02, false), [0, -0.3, -1.6]);
  m.add("gold", tube(archOutline(3.78, 4.04, 28).map(([x, y]) => [x, y - 0.3, -1.5] as V3), 0.035, 120));
  m.add("gold", tube(archOutline(3.36, 3.82, 28).map(([x, y]) => [x, y - 0.3, -1.49] as V3), 0.012, 120));
  m.add("ivory", lathe([[0, -0.3], [2.1, -0.3], [2.12, -0.24], [2.05, -0.04], [2.0, 0], [0, 0]], 72)).add("gold", hoop(2.1, 0.022, TAU, 96), [0, -0.12, 0], [Math.PI / 2, 0, 0]);
  return m.done();
}
