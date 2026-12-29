import type { StepKey } from "@/components/site/landing/step-keys";
import { dome } from "./service-models";
import { ball, box, dice, disc, hoop, type Kit, lathe, mix, type Model, tube } from "./kit";

/* One object for each step of a booking. They stand upright and face the visitor. */

const TAU = Math.PI * 2;

/** A desk calendar with one day ringed. */
function plan(kit: Kit): Model {
  const m = kit.build();
  m.add("wood", box(1.7, 0.12, 0.9, 0.05), [0, 0.06, 0]);
  const page = m.sub([0, 0.12, 0.1]);
  page.add("forest", box(1.5, 1.5, 0.1, 0.05), [0, 0.76, -0.06]).add("paper", box(1.38, 1.36, 0.05, 0.02), [0, 0.74, 0.02]).add("alta", box(1.38, 0.3, 0.06, 0.02), [0, 1.28, 0.03]);
  for (let i = 0; i < 6; i++) page.add("gold", hoop(0.07, 0.018), [-0.55 + i * 0.22, 1.5, 0], [0, Math.PI / 2, 0]);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) if (!(r === 2 && c === 3)) page.add("leaf", box(0.11, 0.11, 0.03, 0.015), [-0.525 + c * 0.21, 0.97 - r * 0.22, 0.045]);
  page.add("alta", box(0.12, 0.12, 0.04, 0.015), [0.105, 0.53, 0.05]);
  page.group.rotation.x = -0.16;
  const ring = m.sub([0.105, 0.65, 0.12]);
  ring.add("gold", hoop(0.16, 0.026));
  return {
    group: m.done(),
    tick(time, on) {
      ring.group.scale.setScalar(on * (1 + Math.sin(time * 3) * 0.06) + 0.001);
      page.group.rotation.x = mix(-0.7, -0.16, on);
    },
  };
}

/** Three cards of cloth, flower and colour to choose from. */
function customise(kit: Kit): Model {
  const m = kit.build();
  const cards = (["alta", "forest", "marigold"] as const).map((colour, i) => {
    const c = m.sub([0, 0.1, i * 0.1 - 0.1]);
    c.add("paper", box(0.98, 1.5, 0.05, 0.05), [0, 0.8, 0]).add(colour, box(0.84, 0.86, 0.06, 0.03), [0, 1.04, 0.01]);
    for (let j = 0; j < 3; j++) c.add((["gold", "rose", "ivory"] as const)[(i + j) % 3]!, disc(0.1, 0.06), [-0.26 + j * 0.26, 0.32, 0.01], [Math.PI / 2, 0, 0]);
    return c.group;
  });
  const flower = m.sub([0.1, 1.16, 0.2]);
  flower.flowers(dome(24, 0.3, 0.1, -0.1), ["#DB5C80", "#FFF1DE", "#EE8A17", "#B3202C"]);
  for (let i = 0; i < 8; i++) flower.add("leaf", ball(0.1, 8), [Math.cos(i * 0.785) * 0.32, -0.1, Math.sin(i * 0.785) * 0.32], [0, -i * 0.785, 0.3], [1.8, 0.14, 0.6]);
  return {
    group: m.done(),
    tick(time, on) {
      cards.forEach((c, i) => {
        c.rotation.z = (1 - i) * 0.3 * on;
        c.position.x = (i - 1) * 0.36 * on;
      });
      flower.group.position.set(0.1 + 0.32 * on, 1.16 + Math.sin(time * 1.4) * 0.03, 0.2);
      flower.group.scale.setScalar(0.4 + 0.6 * on);
      flower.group.rotation.y = time * 0.5;
    },
  };
}

/** A written page with a gold seal. The lines are lines: no invented words or sums. */
function quotation(kit: Kit): Model {
  const m = kit.build();
  const page = m.sub([0, 0.1, 0]);
  page.add("paper", box(1.32, 1.74, 0.04, 0.03), [0, 0.88, 0]).add("forest", box(0.62, 0.09, 0.05, 0.02), [-0.26, 1.54, 0.005]);
  for (let i = 0; i < 6; i++) page.add("leaf", box(0.56 - (i % 3) * 0.09, 0.045, 0.05, 0.015), [-0.28 - (i % 3) * 0.045, 1.32 - i * 0.15, 0.002]).add("brass", box(0.2, 0.045, 0.05, 0.015), [0.42, 1.32 - i * 0.15, 0.002]);
  page.add("gold", box(1.1, 0.02, 0.05, 0.005), [0, 0.44, 0.002]);
  const seal = m.sub([0.36, 0.42, 0.08]);
  seal.add("alta", box(0.13, 0.5, 0.025, 0.01), [-0.08, -0.22, -0.02], [0, 0, -0.22]).add("alta", box(0.13, 0.5, 0.025, 0.01), [0.08, -0.22, -0.02], [0, 0, 0.22]);
  seal.add("gold", disc(0.23, 0.07), [0, 0, 0], [Math.PI / 2, 0, 0]).add("brass", hoop(0.15, 0.018), [0, 0, 0.04]);
  for (let i = 0; i < 16; i++) seal.add("gold", ball(0.05, 10), [Math.cos((i / 16) * TAU) * 0.23, Math.sin((i / 16) * TAU) * 0.23, 0]);
  return {
    group: m.done(),
    tick(time, on) {
      page.group.rotation.y = Math.sin(time * 0.8) * 0.12;
      seal.group.scale.setScalar(0.001 + on);
      seal.group.position.z = 0.08 + (1 - on) * 1.2;
      seal.group.rotation.z = (1 - on) * 2;
    },
  };
}

/** Coins, stacked, with the last one turning in the air. */
function advance(kit: Kit): Model {
  const m = kit.build();
  const coin = (part: typeof m, x: number, y: number, z: number, flat: boolean) => {
    const turn = flat ? ([0, 0, 0] as const) : ([Math.PI / 2, 0, 0] as const);
    part.add("gold", lathe([[0, -0.05], [0.4, -0.05], [0.42, -0.03], [0.42, 0.03], [0.4, 0.05], [0.35, 0.05], [0.34, 0.03], [0, 0.03]], 48), [x, y, z], turn);
  };
  for (let i = 0; i < 6; i++) coin(m, -0.42 + Math.sin(i * 2.1) * 0.03, 0.06 + i * 0.11, 0, true);
  for (let i = 0; i < 3; i++) coin(m, 0.5 + Math.cos(i * 1.7) * 0.03, 0.06 + i * 0.11, 0.1, true);
  const top = m.sub([0.12, 1.36, 0.1]);
  coin(top, 0, 0, 0, false);
  // The rupee sign, bent from gold wire
  for (const z of [0.045, -0.045]) {
    top.add("brass", tube([[-0.16, 0.2, z], [0, 0.2, z], [0.16, 0.2, z]], 0.022, 6)).add("brass", tube([[-0.16, 0.1, z], [0, 0.1, z], [0.16, 0.1, z]], 0.022, 6));
    top.add("brass", tube([[-0.14, 0.2, z], [0.02, 0.19, z], [0.09, 0.1, z], [0.02, 0.0, z], [-0.14, -0.01, z]], 0.022, 20)).add("brass", tube([[-0.1, -0.01, z], [0, -0.12, z], [0.11, -0.25, z]], 0.022, 8));
  }
  return {
    group: m.done(),
    tick(time, on) {
      top.group.position.y = mix(0.85, 1.4, on) + Math.sin(time * 1.5) * 0.04;
      top.group.rotation.y = Math.sin(time * 0.9) * 0.7 + (1 - on) * 6;
    },
  };
}

/** A party popper, with its paper in the air. */
function celebrate(kit: Kit): Model {
  const m = kit.build();
  const cone = m.sub([-0.35, 0.2, 0]);
  cone.add("alta", lathe([[0, 0], [0.05, 0.02], [0.36, 0.92], [0.33, 0.93], [0, 0.7]], 40));
  for (const [r, y] of [[0.12, 0.23], [0.21, 0.5], [0.3, 0.76]] as const) cone.add("gold", hoop(r + 0.012, 0.022), [0, y, 0], [Math.PI / 2, 0, 0]);
  cone.add("gold", hoop(0.355, 0.035), [0, 0.92, 0], [Math.PI / 2, 0, 0]);
  cone.group.rotation.z = -0.62;
  const roll = dice(23);
  const bits = Array.from({ length: 34 }, (_, i) => {
    const s = m.sub();
    const colour = (["gold", "rose", "saffron", "leaf", "ivory", "marigold"] as const)[i % 6]!;
    if (i % 5 === 0) s.add(colour, tube([[0, 0, 0], [0.08, 0.1, 0.05], [0.02, 0.2, 0], [0.1, 0.3, -0.04]], 0.018, 14));
    else if (i % 2) s.add(colour, box(0.11, 0.07, 0.015, 0.005));
    else s.add(colour, disc(0.05, 0.015, 12));
    return { g: s.group, a: 0.95 + (roll() - 0.5) * 1.5, far: 0.55 + roll() * 0.95, z: (roll() - 0.5) * 0.9, spin: roll() * 3 };
  });
  return {
    group: m.done(),
    tick(time, on) {
      cone.group.scale.setScalar(1 + Math.max(0, Math.sin(on * Math.PI)) * 0.12);
      for (const b of bits) {
        const far = b.far * on;
        b.g.position.set(0.15 + Math.cos(b.a) * far, 0.92 + Math.sin(b.a) * far + Math.sin(time * 1.1 + b.spin * 4) * 0.05, b.z * on);
        b.g.rotation.set(time * 0.7 + b.spin, time * 0.5 + b.spin * 2, b.spin);
        b.g.scale.setScalar(0.001 + on);
      }
    },
  };
}

export const STEP_MODELS: Record<StepKey, (kit: Kit) => Model> = { plan, customise, quotation, advance, celebrate };
