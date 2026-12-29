import * as THREE from "three";
import type { ServiceKey } from "@/core/service-types";
import { ball, box, COLOURS, dice, disc, type Flower, hoop, type Kit, lathe, mix, type Model, rod, slab, tube, turned, type V3 } from "./kit";

/* One object for each of the twelve services (SRV-01). None of them is a drinking glass. */

const TAU = Math.PI * 2;

/** Flowers filling a dome, for bouquets and arrangements. */
export function dome(count: number, r: number, size: number, y: number, seed = 3): Flower[] {
  const roll = dice(seed);
  return Array.from({ length: count }, (_, i) => {
    const k = (i + 0.5) / count;
    const up = Math.acos(1 - k * 1.05);
    const a = i * 2.39996;
    return { at: [Math.sin(up) * Math.cos(a) * r, y + Math.cos(up) * r * 0.85, Math.sin(up) * Math.sin(a) * r], size: size * (0.85 + roll() * 0.35) };
  });
}

function steam(kit: Kit, at: V3) {
  const puffs = [0, 1, 2, 3].map(() => kit.glow(0.5, "#FFF6E6", 0));
  for (const p of puffs) p.position.set(...at);
  return {
    puffs,
    tick(time: number, on: number) {
      puffs.forEach((p, i) => {
        const k = (time * 0.32 + i / puffs.length) % 1;
        p.position.set(at[0] + Math.sin(k * 5 + i) * 0.13, at[1] + k * 1.05, at[2]);
        p.scale.setScalar(0.35 + k * 0.6);
        p.material.opacity = Math.sin(k * Math.PI) * 0.2 * on;
      });
    },
  };
}

function catering(kit: Kit): Model {
  const m = kit.build();
  m.add("wood", lathe([[0, 0], [0.62, 0], [0.62, 0.07], [0.16, 0.13], [0.12, 0.42], [0.3, 0.5], [0, 0.5]]));
  m.add("gold", lathe([[0, 0.5], [0.95, 0.5], [1.08, 0.57], [1.1, 0.6], [1.05, 0.61], [0.92, 0.55], [0, 0.55]], 64));
  m.add("gold", hoop(1.08, 0.025), [0, 0.6, 0], [Math.PI / 2, 0, 0]);
  // Basanti pulao under the cover, with bay leaves and a ring of kebabs.
  m.add("saffron", turned([[0.62, 0.55], [0.6, 0.62], [0.42, 0.84], [0.2, 0.97], [0, 1]]));
  const roll = dice(11);
  for (let i = 0; i < 130; i++) {
    const a = roll() * TAU;
    const k = Math.sqrt(roll());
    m.add(roll() > 0.25 ? "saffron" : "ivory", new THREE.CapsuleGeometry(0.017, 0.055, 2, 5), [Math.cos(a) * k * 0.58, 0.58 + (1 - k * k) * 0.42, Math.sin(a) * k * 0.58], [roll() * 3, roll() * 3, roll() * 3]);
  }
  m.around(9, (a) => m.add("marigold", ball(0.1, 12), [Math.cos(a) * 0.79, 0.62, Math.sin(a) * 0.79], [0, 0, 0], [1.1, 0.75, 1.1]));
  m.add("leaf", ball(0.13, 10), [0.1, 1.02, 0], [0, 0.6, 0.4], [1.6, 0.12, 0.5]).add("leaf", ball(0.13, 10), [-0.1, 1.02, 0.04], [0, -0.8, -0.3], [1.6, 0.12, 0.5]);
  const lid = m.sub([0, 0.6, 0]);
  lid.add("gold", turned([[0.94, 0], [0.94, 0.2], [0.82, 0.5], [0.55, 0.74], [0.2, 0.85], [0, 0.86]], 64));
  lid.add("gold", hoop(0.94, 0.03), [0, 0.02, 0], [Math.PI / 2, 0, 0]).add("gold", rod(0.03, 0.12), [0, 0.9, 0]).add("wood", ball(0.09), [0, 1.0, 0]);
  const vapour = steam(kit, [0, 1, 0]);
  m.put(...vapour.puffs);
  return {
    group: m.done(),
    tick(time, on) {
      lid.group.position.set(-on * 0.55, 0.6 + on * 1.0, 0);
      lid.group.rotation.z = on * 0.62 + Math.sin(time * 1.4) * 0.03 * on;
      vapour.tick(time, on);
    },
  };
}

function decoration(kit: Kit): Model {
  const m = kit.build();
  m.add("ivory", disc(1.12, 0.1), [0, 0.05, 0]).add("gold", hoop(1.12, 0.02), [0, 0.1, 0], [Math.PI / 2, 0, 0]);
  m.add("gold", hoop(0.98, 0.035, TAU, 80), [0, 1.08, 0]).add("gold", hoop(0.86, 0.016, TAU, 80), [0, 1.08, 0]);
  const flowers: Flower[] = [];
  const roll = dice(5);
  const spray = (from: number, to: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const a = mix(from, to, k);
      const fat = Math.sin(k * Math.PI);
      for (let j = 0; j < 3; j++) {
        const r = 0.98 + (roll() - 0.5) * 0.34 * fat;
        flowers.push({ at: [Math.cos(a) * r, 1.08 + Math.sin(a) * r, (roll() - 0.3) * 0.3 * fat], size: 0.07 + 0.065 * fat * roll(), colour: [COLOURS.rose, "#FFF4E4", COLOURS.alta, COLOURS.marigold][Math.floor(roll() * 4)] });
      }
    }
  };
  spray(0.35, 2.3, 26);
  spray(3.7, 5.0, 17);
  m.flowers(flowers);
  for (let i = 0; i < 16; i++) {
    const a = 0.3 + (i / 15) * 2.1;
    m.add("leaf", ball(0.1, 8), [Math.cos(a) * 1.13, 1.08 + Math.sin(a) * 1.13, -0.04], [0, 0, a], [1.9, 0.6, 0.18]);
  }
  // Two falls of cloth, tied at the side.
  for (const side of [-1, 1]) {
    const cloth = new THREE.PlaneGeometry(0.62, 1.85, 24, 16);
    const p = cloth.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const k = 0.5 - p.getY(i) / 1.85; // 0 at the top
      const waist = 0.45 + 0.55 * Math.abs(k - 0.62) ** 0.7;
      p.setXYZ(i, side * 0.6 + p.getX(i) * waist * 1.25 + side * Math.sin(k * 2.2) * 0.2, 1.05 + p.getY(i) + 0.05, -0.18 + Math.sin(p.getX(i) * 42) * 0.045);
    }
    cloth.computeVertexNormals();
    m.add("cloth", cloth).add("gold", hoop(0.16, 0.02), [side * 0.82, 0.86, -0.17], [1.35, 0, 0], [1, 1, 0.5]);
  }
  const lamp = m.sub([0, 1.92, 0]);
  lamp.add("gold", rod(0.008, 0.5), [0, -0.25, 0]).add("gold", lathe([[0, -0.86], [0.1, -0.82], [0.19, -0.68], [0.12, -0.52], [0.03, -0.48]], 8)).add("bulb", ball(0.09), [0, -0.68, 0], [0, 0, 0], [1, 1.2, 1]);
  const light = kit.glow(1.1);
  light.position.y = -0.68;
  lamp.put(light);
  return {
    group: m.done(),
    tick(time, on) {
      lamp.group.rotation.z = Math.sin(time * 1.5) * (0.05 + 0.13 * on);
      light.material.opacity = 0.35 + 0.45 * on;
    },
  };
}

function lighting(kit: Kit): Model {
  const m = kit.build();
  for (const x of [-0.95, 0.95]) {
    m.add("black", box(0.46, 0.08, 0.46), [x, 0.04, 0]);
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.add("silver", rod(0.018, 2), [x + dx * 0.085, 1.05, dz * 0.085]);
    for (let i = 0; i < 9; i++) m.add("silver", rod(0.01, 0.27), [x, 0.2 + i * 0.21, 0.085], [0, 0, i % 2 ? 0.7 : -0.7]).add("silver", rod(0.01, 0.27), [x + 0.085, 0.2 + i * 0.21, 0], [i % 2 ? 0.7 : -0.7, 0, 0]);
  }
  for (const [dy, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.add("silver", rod(0.018, 2.1), [0, 2.05 + dy * 0.085, dz * 0.085], [0, 0, Math.PI / 2]);
  for (let i = 0; i < 9; i++) m.add("silver", rod(0.01, 0.27), [-0.84 + i * 0.21, 2.05, 0.085], [0, 0, i % 2 ? 0.7 : -0.7]);
  const colours = ["#FFC25A", "#FF6F7D", "#FFE9BE"];
  const heads = [-0.6, 0, 0.6].map((x, i) => {
    const head = m.sub([x, 1.86, 0.02]);
    head.add("black", lathe([[0, 0.12], [0.1, 0.12], [0.13, 0.04], [0.15, -0.26], [0.17, -0.3], [0.14, -0.3], [0.12, -0.2]], 28)).add("gold", hoop(0.165, 0.012), [0, -0.3, 0], [Math.PI / 2, 0, 0]).add("bulb", disc(0.13, 0.02), [0, -0.25, 0]);
    const cone = kit.own(new THREE.CylinderGeometry(0.12, 0.52, 1.7, 40, 1, true));
    // The beam gets weaker on its way down.
    const uv = cone.getAttribute("uv");
    const shade = new Float32Array(uv.count * 3);
    const c = new THREE.Color(colours[i]);
    for (let j = 0; j < uv.count; j++) c.clone().multiplyScalar(uv.getY(j) ** 1.7).toArray(shade, j * 3);
    cone.setAttribute("color", new THREE.BufferAttribute(shade, 3));
    const beam = new THREE.Mesh(cone, kit.own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    beam.position.y = -1.15;
    beam.raycast = () => {};
    const flare = kit.glow(0.8, colours[i], 0.6);
    flare.position.y = -0.3;
    head.put(beam, flare);
    return { head, beam, flare };
  });
  return {
    group: m.done(),
    tick(time, on) {
      heads.forEach(({ head, beam, flare }, i) => {
        head.group.rotation.z = Math.sin(time * 1.1 + i * 2) * (0.1 + 0.3 * on) + (1 - i) * -0.12;
        head.group.rotation.x = -0.12 + Math.cos(time * 0.9 + i) * 0.14 * on;
        beam.material.opacity = 0.16 + 0.5 * on;
        flare.material.opacity = 0.35 + 0.5 * on;
      });
    },
  };
}

function photography(kit: Kit): Model {
  const m = kit.build();
  m.around(3, (a) => {
    const [x, z] = [Math.cos(a + 0.5), Math.sin(a + 0.5)];
    m.add("black", tube([[x * 0.08, 1.12, z * 0.08], [x * 0.42, 0.52, z * 0.42]], 0.045), [0, 0, 0]);
    m.add("silver", tube([[x * 0.4, 0.55, z * 0.4], [x * 0.68, 0.03, z * 0.68]], 0.028)).add("rubber", ball(0.05, 10), [x * 0.69, 0.04, z * 0.69]);
  });
  m.add("black", disc(0.14, 0.12), [0, 1.14, 0]).add("gold", hoop(0.14, 0.014), [0, 1.17, 0], [Math.PI / 2, 0, 0]);
  const cam = m.sub([0, 1.55, 0]);
  cam.add("black", box(1.02, 0.62, 0.4, 0.09)).add("rubber", box(1.03, 0.34, 0.41, 0.05), [0, -0.05, 0]);
  cam.add("black", slab([[-0.24, 0], [0.24, 0], [0.17, 0.2], [-0.17, 0.2]], 0.3, 0.03, false), [0, 0.28, 0]);
  cam.add("gold", disc(0.07, 0.07), [0.37, 0.34, 0]).add("alta", disc(0.045, 0.06), [-0.38, 0.33, 0.06]);
  cam.add("black", lathe([[0.31, 0], [0.31, 0.16], [0.28, 0.18], [0.28, 0.38], [0.3, 0.4], [0.3, 0.56], [0.25, 0.56], [0.22, 0.46], [0, 0.46]], 48), [0, -0.03, 0.18], [Math.PI / 2, 0, 0]);
  cam.add("gold", hoop(0.302, 0.016), [0, -0.03, 0.6]).add("rubber", lathe([[0.295, 0.2], [0.295, 0.35]], 48), [0, -0.03, 0.18], [Math.PI / 2, 0, 0]);
  cam.add("pane", ball(0.235, 32), [0, -0.03, 0.6], [0, 0, 0], [1, 1, 0.32]);
  const strobe = kit.build();
  strobe.add("paper", box(0.27, 0.11, 0.03), [0, 0.42, 0.17]);
  cam.put(strobe.done());
  const flash = kit.glow(3.4, "#FFFFFF", 0);
  flash.position.set(0, 0.42, 0.5);
  cam.put(flash);
  return {
    group: m.done(),
    tick(time, on) {
      cam.group.rotation.y = Math.sin(time * 0.7) * (0.12 + 0.2 * on);
      cam.group.rotation.x = Math.sin(time * 0.9) * 0.05 * on;
      const k = (time % 2.6) / 0.35;
      flash.material.opacity = k < 1 ? (1 - k) ** 2 * on : 0;
    },
  };
}

function makeup(kit: Kit): Model {
  const m = kit.build();
  m.add("ivory", box(2.0, 0.14, 0.9, 0.06), [0, 0.5, 0]).add("gold", box(2.02, 0.025, 0.92, 0.01), [0, 0.42, 0]);
  for (const x of [-0.85, 0.85]) for (const z of [-0.32, 0.32]) m.add("gold", rod(0.03, 0.42, 0.045), [x, 0.21, z]);
  m.add("gold", lathe([[0, 0.57], [0.24, 0.57], [0.22, 0.61], [0.05, 0.65], [0.04, 0.78], [0, 0.78]]), [0, 0, -0.16]);
  m.add("gold", hoop(0.72, 0.06, TAU, 72), [0, 1.48, -0.16]).add("mirror", disc(0.7, 0.03, 64), [0, 1.48, -0.16], [Math.PI / 2, 0, 0]).add("wood", disc(0.72, 0.04, 64), [0, 1.48, -0.21], [Math.PI / 2, 0, 0]);
  const bulbs = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * TAU;
    m.add("bulb", ball(0.055, 14), [Math.cos(a) * 0.72, 1.48 + Math.sin(a) * 0.72, -0.08]);
    const g = kit.glow(0.42);
    g.position.set(Math.cos(a) * 0.72, 1.48 + Math.sin(a) * 0.72, -0.02);
    m.put(g);
    return g;
  });
  // Lipstick, powder box and brushes.
  m.add("gold", disc(0.09, 0.2), [0.62, 0.67, 0.18]).add("black", disc(0.1, 0.12), [0.62, 0.63, 0.18]);
  const stick = m.sub([0.62, 0.77, 0.18]);
  stick.add("alta", lathe([[0, 0.24], [0.03, 0.235], [0.065, 0.19], [0.065, 0]], 24));
  m.add("rose", lathe([[0, 0.57], [0.2, 0.57], [0.21, 0.64], [0, 0.64]]), [-0.3, 0, 0.22]).add("gold", hoop(0.2, 0.012), [-0.3, 0.64, 0.22], [Math.PI / 2, 0, 0]);
  m.add("gold", lathe([[0.1, 0.57], [0.12, 0.8], [0.1, 0.8], [0.09, 0.6]]), [-0.72, 0, 0.05]);
  for (const [dx, lean] of [[-0.03, 0.14], [0.03, -0.1], [0, 0.02]] as const) m.add("wood", rod(0.013, 0.36), [-0.72 + dx, 0.88, 0.05], [0, 0, lean]).add("rose", ball(0.05, 12), [-0.72 + dx - lean * 0.2, 1.1, 0.05], [0, 0, lean], [0.8, 1.5, 0.8]);
  return {
    group: m.done(),
    tick(time, on) {
      stick.group.position.y = 0.66 + on * 0.11;
      bulbs.forEach((g, i) => (g.material.opacity = 0.22 + on * (0.35 + 0.35 * Math.max(0, Math.sin(time * 2.2 - i * 0.45)))));
    },
  };
}

/** The cut face of an orange or a lime, as wedges on a disc. */
function citrus(m: ReturnType<Kit["build"]>, skin: "marigold" | "leaf", flesh: "saffron" | "leaf", r: number): void {
  m.add(skin, disc(r, 0.09), [0, 0, 0], [Math.PI / 2, 0, 0]).add("paper", disc(r * 0.92, 0.1), [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 8; i++) {
    const wedge = new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.12, 8, 1, false, 0.07, TAU / 8 - 0.14);
    m.add(flesh === "leaf" ? "leaf" : i % 2 ? "saffron" : "marigold", wedge, [0, 0, 0], [Math.PI / 2, (i / 8) * TAU, 0]);
  }
}

/** Drinks without a glass: a shaker, a green coconut with a straw, and fruit in the air. */
function mocktail(kit: Kit): Model {
  const m = kit.build();
  m.add("wood", lathe([[0, 0], [1.05, 0], [1.08, 0.05], [1.05, 0.12], [0, 0.12]], 56)).add("gold", hoop(1.07, 0.02), [0, 0.06, 0], [Math.PI / 2, 0, 0]);
  const shaker = m.sub([-0.38, 0.12, 0.05]);
  shaker.add("gold", lathe([[0, 0], [0.25, 0], [0.27, 0.03], [0.33, 0.7], [0.34, 0.86], [0.36, 0.88], [0.36, 0.93], [0.33, 0.96], [0.29, 1.15], [0.17, 1.27], [0.17, 1.34], [0.185, 1.35], [0.17, 1.52], [0.1, 1.57], [0, 1.58]], 56));
  for (const y of [0.24, 0.3, 0.36]) shaker.add("forest", hoop(0.287 + y * 0.04, 0.011), [0, y, 0], [Math.PI / 2, 0, 0]);
  m.add("leaf", turned([[0, 0], [0.24, 0.02], [0.42, 0.22], [0.46, 0.46], [0.36, 0.72], [0.27, 0.8]], 40), [0.46, 0.12, 0.12]).add("ivory", lathe([[0.27, 0.8], [0.24, 0.81], [0.21, 0.74], [0, 0.73]], 40), [0.46, 0.12, 0.12]);
  m.add("alta", rod(0.026, 0.72), [0.56, 1.1, 0.1], [0, 0, -0.24]);
  m.add("rose", new THREE.ConeGeometry(0.3, 0.13, 12), [0.26, 1.27, 0.12], [0.1, 0, 0.42]).add("wood", rod(0.01, 0.6), [0.35, 1.04, 0.12], [0, 0, 0.42]);
  const fruit = ([["marigold", "saffron", 0.3], ["leaf", "leaf", 0.2], ["marigold", "saffron", 0.24]] as const).map(([skin, flesh, r]) => {
    const f = m.sub();
    citrus(f, skin, flesh, r);
    return f;
  });
  return {
    group: m.done(),
    tick(time, on) {
      const beat = Math.sin(time * 15) * on * Math.max(0, Math.sin(time * 1.3));
      shaker.group.position.y = 0.12 + on * 0.22 + beat * 0.05;
      shaker.group.rotation.z = on * 0.16 + beat * 0.06;
      fruit.forEach((f, i) => {
        const a = time * 0.6 + (i / 3) * TAU;
        const r = 0.78 + on * 0.22;
        f.group.position.set(Math.cos(a) * r, mix(0.34, 1.35 + Math.sin(time * 1.2 + i * 2) * 0.2, on), Math.sin(a) * r * 0.8);
        f.group.rotation.set(time * 0.5 * on + 0.3, a, time * 0.4 * on);
      });
    },
  };
}

function sound(kit: Kit): Model {
  const m = kit.build();
  const cones: THREE.Group[] = [];
  m.add("black", box(0.98, 1.3, 0.72, 0.05), [-0.38, 0.67, -0.05]).add("black", box(0.86, 0.68, 0.62, 0.05), [-0.38, 1.67, -0.05]);
  m.add("gold", box(1.0, 0.025, 0.74, 0.01), [-0.38, 1.325, -0.05]);
  const cone = (x: number, y: number, r: number) => {
    m.add("silver", hoop(r, 0.022), [x, y, 0.315]);
    const c = m.sub([x, y, 0.318]);
    c.add("rubber", turned([[0, 0.004], [r * 0.3, 0.004], [r * 0.7, 0.03], [r * 0.84, 0.06], [r * 0.98, 0.01]].reverse() as [number, number][], 44), [0, 0, 0], [Math.PI / 2, 0, 0]);
    c.add("gold", ball(r * 0.32, 24), [0, 0, 0], [0, 0, 0], [1, 1, 0.55]);
    cones.push(c.group);
  };
  cone(-0.38, 0.56, 0.38);
  cone(-0.38, 1.1, 0.15);
  cone(-0.38, 1.67, 0.24);
  for (const x of [-0.7, -0.06]) m.add("silver", disc(0.05, 0.03), [x, 1.67, 0.26], [Math.PI / 2, 0, 0]);
  // The dhak: no Bengali celebration without one.
  const dhak = m.sub([0.66, 0.5, 0.2]);
  dhak.add("wood", turned([[0.3, -0.52], [0.41, -0.2], [0.43, 0], [0.41, 0.2], [0.3, 0.52]], 40), [0, 0, 0], [0, 0, Math.PI / 2]);
  for (const x of [-1, 1]) dhak.add("ivory", disc(0.29, 0.05), [x * 0.52, 0, 0], [0, 0, Math.PI / 2]).add("alta", hoop(0.31, 0.035), [x * 0.5, 0, 0], [0, Math.PI / 2, 0]);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const b = a + TAU / 32;
    dhak.add("ivory", tube([[-0.5, Math.cos(a) * 0.31, Math.sin(a) * 0.31], [0, Math.cos((a + b) / 2) * 0.445, Math.sin((a + b) / 2) * 0.445], [0.5, Math.cos(b) * 0.31, Math.sin(b) * 0.31]], 0.009, 10));
  }
  for (let i = 0; i < 14; i++) dhak.add(i % 3 ? "paper" : "alta", ball(0.07, 8), [-0.42 - (i % 3) * 0.05, 0.36 + (i % 5) * 0.085, (i / 13 - 0.5) * 0.34], [0, 0, (i % 5) * 0.12 + 0.2], [0.55, 2.1, 0.35]);
  return {
    group: m.done(),
    tick(time, on) {
      const beat = Math.max(0, Math.sin(time * 7.2)) ** 6;
      cones.forEach((c, i) => {
        c.position.z = 0.318 + beat * 0.055 * on * (i === 0 ? 1 : 0.6);
        c.scale.setScalar(1 + beat * 0.035 * on);
      });
      dhak.group.rotation.x = Math.sin(time * 7.2) * 0.06 * on;
      dhak.group.position.y = 0.5 + beat * 0.07 * on;
    },
  };
}

function chair(m: ReturnType<Kit["build"]>, cushion: "alta" | "forest") {
  for (const x of [-0.17, 0.17]) {
    m.add("gold", rod(0.018, 0.95), [x, 0.475, -0.17]).add("gold", rod(0.018, 0.44), [x, 0.22, 0.17]);
  }
  for (const y of [0.62, 0.78, 0.94]) m.add("gold", rod(0.015, 0.36), [0, y, -0.17], [0, 0, Math.PI / 2]);
  for (const x of [-0.08, 0, 0.08]) m.add("gold", rod(0.01, 0.32), [x, 0.78, -0.17]);
  m.add("gold", box(0.42, 0.04, 0.4), [0, 0.45, 0]).add(cushion, box(0.4, 0.07, 0.38, 0.035), [0, 0.5, 0]);
}

function furniture(kit: Kit): Model {
  const m = kit.build();
  m.add("ivory", disc(1.24, 0.06, 64), [0, 0.03, 0]);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    if (i % 2) m.add("gold", rod(0.026, 1.62), [Math.cos(a) * 1.08, 0.86, Math.sin(a) * 1.08]);
  }
  const roof = m.sub([0, 1.62, 0]);
  for (let i = 0; i < 16; i++) {
    const wedge = new THREE.LatheGeometry([[1.24, -0.14], [1.24, 0], [0.8, 0.22], [0.36, 0.52], [0.05, 0.86]].map(([x, y]) => new THREE.Vector2(x, y)), 4, (i / 16) * TAU, TAU / 16);
    roof.add(i % 2 ? "forest" : "cloth", wedge);
  }
  roof.add("gold", ball(0.07), [0, 0.92, 0]).add("gold", hoop(1.24, 0.018), [0, 0, 0], [Math.PI / 2, 0, 0]);
  const cloth = new THREE.CylinderGeometry(0.46, 0.56, 0.56, 72, 4, true);
  const p = cloth.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const fold = 1 + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 14) * 0.06 * (0.5 - p.getY(i) / 0.56);
    p.setXYZ(i, p.getX(i) * fold, p.getY(i), p.getZ(i) * fold);
  }
  cloth.computeVertexNormals();
  m.add("cloth", cloth, [0, 0.34, 0]).add("cloth", disc(0.465, 0.02), [0, 0.62, 0]).add("gold", hoop(0.463, 0.01), [0, 0.62, 0], [Math.PI / 2, 0, 0]);
  m.add("gold", lathe([[0, 0], [0.09, 0], [0.06, 0.04], [0.1, 0.14], [0.07, 0.18]]), [0, 0.63, 0]).flowers(dome(12, 0.13, 0.055, 0.8));
  const seats = [0.55, 2.6, 4.7].map((a, i) => {
    const s = m.sub();
    chair(s, i % 2 ? "forest" : "alta");
    s.group.rotation.y = Math.PI + a;
    return { s, a };
  });
  return {
    group: m.done(),
    tick(time, on) {
      for (const { s, a } of seats) s.group.position.set(Math.sin(a) * mix(0.66, 0.84, on), 0.06, Math.cos(a) * mix(0.66, 0.84, on));
      roof.group.position.y = 1.62 + on * 0.16 + Math.sin(time * 1.2) * 0.012;
    },
  };
}

function flowers(kit: Kit): Model {
  const m = kit.build();
  m.add("gold", turned([[0, 0], [0.42, 0], [0.42, 0.05], [0.2, 0.12], [0.13, 0.24], [0.3, 0.36], [0.47, 0.58], [0.48, 0.74], [0.36, 0.9], [0.32, 0.96], [0.41, 1.04], [0.38, 1.05], [0.28, 0.97]], 56));
  for (const s of [-1, 1]) m.add("gold", hoop(0.17, 0.025, Math.PI * 1.2), [s * 0.45, 0.78, 0], [0, 0, s > 0 ? -1.9 : 1.2]);
  m.add("alta", hoop(0.485, 0.02), [0, 0.66, 0], [Math.PI / 2, 0, 0]);
  const bunch = m.sub([0, 1.02, 0]);
  bunch.flowers(dome(74, 0.72, 0.15, 0), [COLOURS.marigold, COLOURS.saffron, COLOURS.rose, "#FFF1DE", COLOURS.alta, COLOURS.marigold]);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    bunch.add("leaf", ball(0.16, 8), [Math.cos(a) * 0.74, 0.0 + (i % 3) * 0.07, Math.sin(a) * 0.74], [0, -a, 0.5 - (i % 3) * 0.3], [1.9, 0.12, 0.62]);
  }
  const petals = kit.flowers(Array.from({ length: 14 }, () => ({ at: [0, 0, 0], size: 0.05 })), [COLOURS.rose, COLOURS.marigold]);
  petals.frustumCulled = false;
  m.put(petals);
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  return {
    group: m.done(),
    tick(time, on) {
      bunch.group.rotation.y = time * 0.25 * on;
      bunch.group.scale.setScalar(0.9 + on * 0.16 + Math.sin(time * 1.6) * 0.012 * on);
      for (let i = 0; i < 14; i++) {
        const k = (time * 0.22 + i / 14) % 1;
        const a = i * 2.4 + time * 0.3;
        at.set(Math.cos(a) * (0.7 + k * 0.45), 1.75 - k * 1.7, Math.sin(a) * (0.7 + k * 0.45));
        q.setFromAxisAngle(size.set(0.6, 0.8, 0).normalize(), time * 2 + i);
        size.set(0.055, 0.012, 0.04).multiplyScalar(on * Math.min(1, (1 - k) * 6));
        petals.setMatrixAt(i, mat.compose(at, q, size));
      }
      petals.instanceMatrix.needsUpdate = true;
    },
  };
}

function hospitality(kit: Kit): Model {
  const m = kit.build();
  m.add("forest", box(1.7, 0.16, 1.3, 0.07), [0, 0.08, 0]).add("gold", box(1.72, 0.025, 1.32, 0.01), [0, 0.1, 0]);
  m.add("black", lathe([[0, 0.16], [0.72, 0.16], [0.74, 0.22], [0.66, 0.3], [0, 0.3]], 56));
  const bell = m.sub([0, 0.34, 0]);
  bell.add("gold", turned([[0.68, 0], [0.66, 0.1], [0.6, 0.3], [0.45, 0.54], [0.22, 0.68], [0, 0.71]], 64)).add("gold", hoop(0.665, 0.022), [0, 0.02, 0], [Math.PI / 2, 0, 0]);
  const knob = m.sub([0, 1.05, 0]);
  knob.add("gold", rod(0.035, 0.16), [0, 0, 0]).add("gold", lathe([[0, 0.14], [0.1, 0.12], [0.13, 0.07], [0.1, 0.05], [0, 0.05]]));
  const rings = [0, 1, 2].map(() => {
    const ring = new THREE.Mesh(kit.own(new THREE.TorusGeometry(1, 0.008, 6, 72)), kit.own(new THREE.MeshBasicMaterial({ color: "#FFD98A", transparent: true, opacity: 0, depthWrite: false })));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.95;
    ring.raycast = () => {};
    m.put(ring);
    return ring;
  });
  // A folded welcome card beside the bell.
  m.add("paper", box(0.42, 0.34, 0.012, 0.005), [0.62, 0.32, 0.5], [-0.42, -0.35, 0]).add("gold", box(0.26, 0.015, 0.014, 0.005), [0.62, 0.34, 0.512], [-0.42, -0.35, 0]);
  return {
    group: m.done(),
    tick(time, on) {
      const k = time % 1.8;
      const hit = Math.exp(-k * 5) * on;
      knob.group.position.y = 1.05 - (k < 0.12 ? Math.sin((k / 0.12) * Math.PI) * 0.07 * on : 0);
      bell.group.rotation.z = Math.sin(k * 42) * 0.045 * hit;
      rings.forEach((r, i) => {
        const w = Math.min(1, Math.max(0, (k - i * 0.16) / 1.1));
        r.scale.setScalar(0.6 + w * 0.85);
        r.material.opacity = w > 0 ? (1 - w) * 0.75 * on : 0;
      });
    },
  };
}

/** The wedding car: a round old Kolkata saloon with marigolds on the bonnet. */
function transport(kit: Kit): Model {
  const m = kit.build();
  const car = m.sub([0, 0.02, 0]);
  car.add("ivory", slab([[-1.22, 0.3], [-1.26, 0.52], [-1.16, 0.7], [-0.8, 0.77], [-0.4, 0.79], [0.3, 0.79], [0.72, 0.78], [1.1, 0.7], [1.24, 0.54], [1.24, 0.32], [0.9, 0.25], [0, 0.23], [-0.9, 0.25]], 0.72, 0.13));
  car.add("ivory", slab([[-0.72, 0.74], [-0.55, 1.08], [-0.34, 1.24], [0, 1.29], [0.3, 1.23], [0.48, 1.06], [0.66, 0.74]], 0.52, 0.12));
  // Windows
  car.add("pane", slab([[-0.56, 0.84], [-0.44, 1.05], [-0.3, 1.15], [-0.05, 1.18], [-0.05, 0.84]], 0.78, 0.01, false)).add("pane", slab([[0.02, 0.84], [0.02, 1.18], [0.22, 1.15], [0.36, 1.03], [0.48, 0.84]], 0.78, 0.01, false));
  car.add("pane", box(0.02, 0.3, 0.6, 0.01), [0.63, 0.98, 0], [0, 0, 0.5]).add("pane", box(0.02, 0.3, 0.6, 0.01), [-0.71, 0.98, 0], [0, 0, -0.42]);
  car.add("gold", box(2.3, 0.03, 1.0, 0.01), [0, 0.56, 0]).add("gold", box(0.08, 0.1, 0.98, 0.035), [1.33, 0.36, 0]).add("gold", box(0.08, 0.1, 0.98, 0.035), [-1.33, 0.36, 0]);
  for (let i = -3; i <= 3; i++) car.add("silver", box(0.03, 0.18, 0.035, 0.01), [1.34, 0.53, i * 0.065]);
  for (const z of [-0.36, 0.36]) {
    car.add("gold", hoop(0.105, 0.02), [1.31, 0.62, z], [0, Math.PI / 2, 0]).add("bulb", ball(0.095, 16), [1.29, 0.62, z], [0, 0, 0], [0.5, 1, 1]).add("alta", ball(0.06, 12), [-1.34, 0.58, z], [0, 0, 0], [0.5, 1.3, 1]);
  }
  const beams = [-0.36, 0.36].map((z) => {
    const g = kit.glow(0.9);
    g.position.set(1.42, 0.62, z);
    car.put(g);
    return g;
  });
  for (const x of [-0.78, 0.8]) for (const z of [-1, 1]) car.add("ivory", hoop(0.31, 0.07, Math.PI), [x, 0.3, z * 0.46]);
  const garland: Flower[] = [];
  for (let i = 0; i <= 12; i++) {
    const k = i / 12 - 0.5;
    garland.push({ at: [1.17 - Math.abs(k) * 1.1, 0.83 + Math.abs(k) * 0.05, k * 0.8], size: 0.062 }, { at: [0.1 + Math.cos(k * 3) * 0.02, 1.43 - Math.abs(k) ** 2.4 * 1.1, k * 0.86], size: 0.06 });
  }
  for (let i = 0; i < 9; i++) garland.push({ at: [0.9 + Math.cos(i * 0.7) * 0.1, 0.88, Math.sin(i * 0.7) * 0.1], size: 0.055, colour: COLOURS.alta });
  car.flowers(garland);
  const wheels = [-0.78, 0.8].flatMap((x) =>
    [-1, 1].map((z) => {
      const w = m.sub([x, 0.27, z * 0.45]);
      w.add("rubber", hoop(0.2, 0.075)).add("ivory", hoop(0.15, 0.018), [0, 0, z * 0.055]).add("gold", disc(0.13, 0.06), [0, 0, z * 0.02], [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 5; i++) w.add("silver", box(0.03, 0.22, 0.02, 0.005), [0, 0, z * 0.055], [0, 0, (i / 5) * Math.PI]);
      return w.group;
    }),
  );
  m.group.rotation.y = -0.5;
  return {
    group: wrap(m.done()),
    tick(time, on) {
      for (const w of wheels) w.rotation.z = -time * 4 * on;
      car.group.position.y = 0.02 + Math.abs(Math.sin(time * 6)) * 0.018 * on;
      car.group.rotation.z = Math.sin(time * 3) * 0.008 * on;
      for (const g of beams) g.material.opacity = 0.25 + 0.55 * on;
    },
  };
}

function custom(kit: Kit): Model {
  const m = kit.build();
  m.add("forest", box(1.3, 0.95, 1.3, 0.05), [0, 0.48, 0]);
  m.add("gold", box(0.22, 0.965, 1.32, 0.01), [0, 0.48, 0]).add("gold", box(1.32, 0.965, 0.22, 0.01), [0, 0.48, 0]);
  const light = kit.glow(2.6, "#FFD27A", 0);
  light.position.y = 1.15;
  m.put(light);
  const lid = m.sub([0, 0.96, 0]);
  lid.add("forest", box(1.42, 0.24, 1.42, 0.05), [0, 0.1, 0]).add("gold", box(0.23, 0.25, 1.44, 0.01), [0, 0.1, 0]).add("gold", box(1.44, 0.25, 0.23, 0.01), [0, 0.1, 0]);
  for (const s of [-1, 1]) lid.add("gold", hoop(0.23, 0.06), [s * 0.22, 0.38, 0], [0, 0, s * 0.5], [1, 0.72, 1.4]);
  lid.add("gold", ball(0.1), [0, 0.28, 0]);
  const gifts = (["alta", "saffron", "rose", "ivory", "marigold"] as const).map((colour, i) => {
    const s = m.sub();
    if (i % 2) s.add(colour, ball(0.15));
    else s.add(colour, new THREE.OctahedronGeometry(0.17));
    s.add("gold", hoop(0.17, 0.014), [0, 0, 0], [Math.PI / 2, 0, 0]);
    return s.group;
  });
  return {
    group: m.done(),
    tick(time, on) {
      lid.group.position.set(on * 0.55, 0.96 + on * 0.75, -on * 0.15);
      lid.group.rotation.z = -on * 0.7;
      light.material.opacity = on * 0.75;
      gifts.forEach((g, i) => {
        const a = time * 0.7 + (i / gifts.length) * TAU;
        g.position.set(Math.cos(a) * 0.42 * on, mix(0.55, 1.45 + Math.sin(time * 1.3 + i * 1.7) * 0.28, on), Math.sin(a) * 0.42 * on);
        g.rotation.set(time + i, time * 0.7, 0);
        g.scale.setScalar(0.3 + 0.7 * on);
      });
    },
  };
}

/** Keeps a model's own turn while the scene turns the outer group. */
function wrap(inner: THREE.Group): THREE.Group {
  const outer = new THREE.Group();
  outer.add(inner);
  return outer;
}

export const SERVICE_MODELS: Record<ServiceKey, (kit: Kit) => Model> = {
  catering,
  decoration,
  lighting,
  "photography-videography": photography,
  "makeup-styling": makeup,
  "mocktail-beverage": mocktail,
  "dj-sound": sound,
  "tent-furniture": furniture,
  "flower-decoration": flowers,
  "hospitality-staff": hospitality,
  transport,
  custom,
};
