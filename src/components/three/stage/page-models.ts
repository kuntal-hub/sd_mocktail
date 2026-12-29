import * as THREE from "three";
import type { PlateDish } from "@/modules/enquiries/plate";
import { ball, box, disc, hoop, type Kit, type Model, rod, slab, tube, turned, type V3 } from "./kit";
import { dish, plate, seat } from "./small-stages";

/* Objects that only the inner pages use: a served thali, a letter with a telephone, and a map with pins. */

const TAU = Math.PI * 2;

/** What lies on the thali of the catering page: rice, dal and curries, a sweet. */
const SERVED: readonly PlateDish[] = ["rice", "chana", "katla", "kosha", "paneer", "chutney", "doi", "rosogolla"];

/** A ball let go from 1: falls, and springs back three times. */
const falling = (k: number) => 1 - THREE.MathUtils.clamp(bounce(k), 0, 1);
function bounce(k: number): number {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  const n = 7.5625;
  const d = 2.75;
  if (k < 1 / d) return n * k * k;
  if (k < 2 / d) return n * (k - 1.5 / d) ** 2 + 0.75;
  if (k < 2.5 / d) return n * (k - 2.25 / d) ** 2 + 0.9375;
  return n * (k - 2.625 / d) ** 2 + 0.984375;
}

/** The brass thali on its banana leaf; the dishes fall into place one after another. */
export function feast(kit: Kit): Model {
  const group = new THREE.Group();
  const table = new THREE.Group();
  table.scale.setScalar(0.9);
  table.position.y = 0.16;
  table.add(plate(kit));
  group.add(table);
  const dishes = SERVED.map((name) => {
    const g = dish(kit, name);
    const [x, z] = seat(name);
    g.position.set(x, 0.02, z);
    table.add(g);
    return g;
  });
  return {
    group,
    tick(time) {
      dishes.forEach((g, i) => {
        const k = (time - 0.5 - i * 0.16) / 0.8;
        g.visible = k > 0;
        const up = falling(k);
        g.position.y = 0.02 + up * 1.9;
        g.rotation.z = up * 0.5;
      });
    },
  };
}

/** A letter in its envelope, sealed with red wax, beside an old dial telephone. */
export function letter(kit: Kit): Model {
  const m = kit.build();
  const phone = m.sub([-0.82, 0, 0.35]);
  phone.add("alta", turned([[0, 0], [0.62, 0], [0.64, 0.08], [0.5, 0.28], [0.34, 0.56], [0.3, 0.6], [0, 0.6]].reverse() as [number, number][], 48), [0, 0, 0], [0, 0, 0], [1.05, 1, 0.9]);
  phone.add("gold", hoop(0.62, 0.022), [0, 0.04, 0], [Math.PI / 2, 0, 0], [1.07, 0.92, 1]);
  const dial = phone.sub([0, 0.33, 0.42]);
  dial.group.rotation.x = -0.62;
  dial.add("gold", disc(0.27, 0.03), [0, 0, 0], [Math.PI / 2, 0, 0]).add("paper", disc(0.11, 0.04), [0, 0, 0.005], [Math.PI / 2, 0, 0]);
  dial.around(10, (a) => dial.add("black", disc(0.036, 0.035, 16), [Math.cos(a) * 0.195, Math.sin(a) * 0.195, 0], [Math.PI / 2, 0, 0]));
  for (const x of [-0.24, 0.24]) phone.add("gold", rod(0.03, 0.2), [x, 0.66, 0]).add("gold", hoop(0.09, 0.022, Math.PI), [x, 0.84, 0], [Math.PI, Math.PI / 2, 0]);
  const receiver = phone.sub([0, 0.86, 0]);
  receiver.add("black", tube([[-0.56, -0.02, 0], [-0.4, 0.1, 0], [0, 0.15, 0], [0.4, 0.1, 0], [0.56, -0.02, 0]], 0.062, 36));
  for (const x of [-0.56, 0.56]) receiver.add("black", turned([[0, 0.05], [0.08, 0.04], [0.12, -0.06], [0.18, -0.16], [0.16, -0.2], [0, -0.2]].reverse() as [number, number][], 28), [x, 0.02, 0]).add("gold", hoop(0.165, 0.014), [x, -0.15, 0], [Math.PI / 2, 0, 0]);

  const post = m.sub([0.78, 0.86, -0.25]);
  post.group.rotation.set(-0.12, -0.28, 0.06);
  const [w, h] = [1.72, 1.14];
  post.add("cloth", box(w, h, 0.05, 0.03), [0, 0, -0.05]);
  const side = (s: number): [number, number][] => [[(-s * w) / 2, -h / 2], [(-s * w) / 2, h / 2], [s * 0.04, -0.03]];
  post.add("ivory", slab(side(1), 0.012, 0.01, false), [0, 0, 0.03]).add("ivory", slab(side(-1), 0.012, 0.01, false), [0, 0, 0.034]);
  post.add("ivory", slab([[-w / 2, -h / 2], [w / 2, -h / 2], [0, 0.08]], 0.014, 0.012, false), [0, 0, 0.055]);
  const page = post.sub([0, 0, 0]);
  page.add("paper", box(1.5, 1.0, 0.018, 0.008), [0, 0.1, 0]).add("alta", box(0.5, 0.05, 0.022, 0.008), [-0.4, 0.44, 0.002]);
  for (let i = 0; i < 4; i++) page.add("leaf", box(1.2 - (i === 3 ? 0.5 : 0), 0.026, 0.022, 0.008), [i === 3 ? -0.25 : 0, 0.33 - i * 0.1, 0.002]);
  const seal = post.sub([0, 0.02, 0.09]);
  seal.add("alta", turned([[0, 0.05], [0.1, 0.05], [0.14, 0.03], [0.17, 0.045], [0.19, 0], [0, -0.02]].reverse() as [number, number][], 30), [0, 0, 0], [Math.PI / 2, 0, 0]).add("gold", hoop(0.09, 0.012), [0, 0, 0.055]);
  return {
    group: m.done(),
    tick(time, on) {
      post.group.position.y = 0.92 + Math.sin(time * 1.1) * 0.05;
      page.group.position.y = 0.16 + on * 0.34 + Math.sin(time * 0.8) * 0.05;
      // A ring every few seconds: the receiver shivers, the dial turns back
      const beat = time % 5;
      receiver.group.rotation.z = beat < 0.7 ? Math.sin(time * 46) * 0.05 * on : 0;
      receiver.group.position.y = 0.86 + (beat < 0.7 ? 0.03 * on : 0);
      dial.group.rotation.z = beat > 2 && beat < 4 ? -Math.sin(((beat - 2) / 2) * Math.PI) * 1.6 : 0;
    },
  };
}

/** A folded paper map with a river, roads and houses; pins drop where we go. */
export function places(kit: Kit): Model {
  const m = kit.build();
  const water = kit.own(new THREE.MeshPhysicalMaterial({ color: "#3E8E95", roughness: 0.2, clearcoat: 1 }));
  const land = kit.own(new THREE.MeshStandardMaterial({ color: "#D9DDB4", roughness: 0.9 }));
  // Four panels, folded up and down in turn
  const W = 0.92;
  const lift = (x: number) => 0.2 + Math.abs(((((x + 2 * W) / W) % 2) + 2) % 2 - 1) * 0.16;
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * W;
    const tilt = Math.atan2(lift(x + W / 2 - 0.001) - lift(x - W / 2 + 0.001), W);
    m.add("paper", box(W / Math.cos(tilt), 0.03, 2.5, 0.01), [x, lift(x) - 0.02, 0], [0, 0, tilt]);
    m.add(land, box(W / Math.cos(tilt) - 0.03, 0.02, 2.3, 0.01), [x, lift(x) + 0.002, 0], [0, 0, tilt]);
  }
  const over = (points: readonly (readonly [number, number])[], up: number): V3[] => points.map(([x, z]) => [x, lift(x) + up, z] as V3);
  const line = (a: readonly [number, number], b: readonly [number, number], bend: number) =>
    Array.from({ length: 13 }, (_, i) => {
      const k = i / 12;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + Math.sin(k * TAU) * bend] as const;
    });
  m.add(water, tube(over(line([-0.5, -1.13], [0.35, 1.13], 0.0).map(([x, z]) => [x + Math.sin(z * 3) * 0.22, z] as const), 0.0), 0.085, 60));
  m.add("gold", tube(over(line([-1.8, 0.35], [1.8, -0.25], 0.18), 0.012), 0.022, 60)).add("gold", tube(over(line([-1.25, -1.1], [-1.05, 1.1], 0), 0.012), 0.018, 30)).add("gold", tube(over(line([1.2, -1.1], [0.95, 1.1], 0), 0.012), 0.018, 30));
  for (const [x, z, s] of [[-1.5, -0.5, 1], [-0.85, 0.85, 0.8], [0.65, -0.7, 1], [1.5, 0.5, 0.9], [0.75, 0.75, 0.7]] as const) {
    m.add("ivory", box(0.2 * s, 0.17 * s, 0.17 * s, 0.01), [x, lift(x) + 0.09 * s, z]).add("alta", new THREE.ConeGeometry(0.17 * s, 0.13 * s, 4), [x, lift(x) + 0.23 * s, z], [0, Math.PI / 4, 0]);
  }
  for (const [x, z] of [[-1.62, 0.0], [-1.45, 0.85], [-0.75, -0.72], [0.55, 0.15], [1.05, -0.95], [1.6, -0.75], [1.45, 0.95], [-0.7, 0.45]] as const) m.add("wood", rod(0.012, 0.08), [x, lift(x) + 0.04, z]).add("leaf", ball(0.075, 12), [x, lift(x) + 0.13, z], [0, 0, 0], [1, 1.25, 1]);
  const pins = ([[-1.15, 0.1, "alta", 1.25], [0.2, -0.45, "gold", 1], [1.12, 0.18, "marigold", 1.1]] as const).map(([x, z, colour, s]) => {
    const pin = m.sub([x, lift(x), z]);
    pin.add(colour, turned([[0, 0], [0.03, 0.1], [0.12, 0.34], [0.2, 0.52], [0.19, 0.68], [0.1, 0.78], [0, 0.8]].reverse() as [number, number][], 32), [0, 0, 0], [0, 0, 0], s).add("ivory", ball(0.095 * s, 16), [0, 0.57 * s, 0.17 * s], [0, 0, 0], [1, 1, 0.6]);
    m.add("gold", hoop(0.16 * s, 0.012), [x, lift(x) + 0.02, z], [Math.PI / 2, 0, 0]);
    return pin.group;
  });
  const base = pins.map((p) => p.position.y);
  return {
    group: m.done(),
    tick(time) {
      pins.forEach((p, i) => {
        p.visible = time > 0.5 + i * 0.35;
        const hop = Math.max(0, Math.sin(time * 1.5 - i * 1.4)) ** 6 * 0.22;
        p.position.y = base[i]! + falling((time - 0.5 - i * 0.35) / 0.8) * 1.6 + (time > 3 ? hop : 0);
        p.rotation.y = Math.sin(time * 0.7 + i) * 0.4;
      });
    },
  };
}
