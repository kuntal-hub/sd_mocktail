import * as THREE from "three";
import type { EventTypeKey } from "@/components/brand/illustrations/event-types";
import { gsap } from "@/components/motion/gsap";
import type { DaysWords } from "@/components/site/landing/layout";
import type { StepKey } from "@/components/site/landing/step-keys";
import type { ThaliControls } from "@/components/site/landing/thali-view";
import type { PlateDish } from "@/modules/enquiries/plate";
import { EVENT_COLOURS, EVENT_MODELS, niche } from "./event-models";
import { ball, box, clamp01, COLOURS, dice, disc, hoop, type Kit, mix, type Model, type Part, smooth, slab, tube, turned } from "./kit";
import { STEP_MODELS } from "./step-models";
import { breathe, lights, melted, mountView, type Size } from "./view";

type Options = { onLost: () => void; signal: AbortSignal };
const TAU = Math.PI * 2;

/* ---------- The days we help with: a street of arches (LP-06) ---------- */

export interface DaysStage {
  /** 0 to n - 1: which arch is in front of the visitor; halves are between two. */
  along: { value: number };
}

export async function daysStage(host: HTMLElement, keys: (EventTypeKey | null)[], words: DaysWords, options: Options): Promise<DaysStage | null> {
  const along = { value: 0 };
  const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 80);
  let size: Size = { w: 1, h: 1 };
  const view = await mountView(
    host,
    async ({ kit, scene, pointer, small }) => {
      const fog = (scene.fog = new THREE.Fog(melted(COLOURS.forest), 20, 40));
      const key = lights(scene, 6, small);
      const stops: { model: Model; group: THREE.Group; on: number; inner: THREE.Group }[] = [];
      for (const name of keys) {
        const kind = name ?? "reception";
        const group = new THREE.Group();
        const model = EVENT_MODELS[kind](kit);
        const inner = new THREE.Group();
        inner.add(model.group);
        inner.position.set(0, 0, 0.1);
        inner.scale.setScalar(1.16);
        group.add(niche(kit, EVENT_COLOURS[kind]), inner);
        const halo = kit.glow(5.2, "#FFC98A", 0.16);
        halo.position.set(0, 2.2, -1.3);
        group.add(halo);
        scene.add(group);
        stops.push({ model, group, on: 0, inner });
        await breathe();
      }
      const ease = { x: 0, y: 0 };
      return {
        scene,
        camera,
        resize(next) {
          size = next;
          camera.aspect = next.w / next.h;
        },
        frame(time, dt) {
          const { side, room } = words;
          const per = 2 * Math.tan((camera.fov * Math.PI) / 360);
          const aspect = size.w / size.h;
          const d = side ? Math.max(5.3 / per, 8.6 / (per * aspect)) : Math.max(4.7 / (per * aspect), 4.5 / (per * Math.max(0.28, room[1] - room[0])));
          fog.near = d + 4;
          fog.far = d + 24;
          ease.x = mix(ease.x, pointer.x, Math.min(1, dt * 3));
          ease.y = mix(ease.y, pointer.y, Math.min(1, dt * 3));
          const spacing = words.stride * per * d * aspect;
          const x = along.value * spacing;
          camera.position.set(x + ease.x * 0.55, 2.1 + ease.y * 0.3, d);
          camera.lookAt(x, 1.62, 0);
          camera.setViewOffset(size.w, size.h, side ? -0.19 * size.w : 0, side ? 0 : (0.5 - (room[0] + room[1]) / 2 - 0.2 / (per * d)) * size.h, size.w, size.h);
          key.position.set(x - 3.3, 8.1, 6.3);
          key.target.position.set(x, 0, 0);
          stops.forEach((stop, i) => {
            const off = i - along.value;
            stop.group.visible = Math.abs(off) < 1.6;
            if (!stop.group.visible) return;
            stop.on = mix(stop.on, Math.abs(off) < 0.5 ? 1 : 0, Math.min(1, dt * 3));
            stop.group.position.x = i * spacing;
            stop.inner.rotation.y = off * 0.9 + ease.x * 0.35;
            stop.inner.scale.setScalar(mix(0.86, 1.16, smooth(stop.on)));
            stop.model.tick?.(time, stop.on);
          });
        },
      };
    },
    options,
  );
  return view ? { along } : null;
}

/* ---------- Build your plate: a brass thali on a banana leaf (LP-04) ---------- */

/** Where each bowl stands on the rim, in the order of the drawing it replaces. */
const BOWLS: Partial<Record<PlateDish, { at: number; food: string; bits: string; r?: number }>> = {
  chana: { at: 0, food: "#B5651D", bits: "#E0A45C" },
  katla: { at: 1, food: "#E9C46A", bits: "#FFF3D6", r: 0.1 },
  kosha: { at: 2, food: "#5E2410", bits: "#8E4220", r: 0.1 },
  paneer: { at: 3, food: "#D9622B", bits: "#FFF6E5" },
  chutney: { at: 4, food: "#6E2417", bits: "#B5522A", r: 0.06 },
  doi: { at: 5, food: "#F2D9B8", bits: "#E9C9A0", r: 0.03 },
  rosogolla: { at: 6, food: "#E8C48C", bits: "#FFFBF0", r: 0.12 },
};

function mound(kit: Kit, part: Part, colour: string, grain: string, seed: number) {
  const base = kit.own(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8 }));
  const bits = kit.own(new THREE.MeshStandardMaterial({ color: grain, roughness: 0.7 }));
  part.add(base, turned([[0.46, 0], [0.42, 0.1], [0.28, 0.24], [0.12, 0.31], [0, 0.32]], 36));
  const roll = dice(seed);
  for (let i = 0; i < 190; i++) {
    const a = roll() * TAU;
    const k = Math.sqrt(roll());
    part.add(roll() > 0.4 ? bits : base, new THREE.CapsuleGeometry(0.016, 0.06, 2, 5), [Math.cos(a) * k * 0.43, 0.035 + (1 - k * k) * 0.3, Math.sin(a) * k * 0.43], [roll() * 3, roll() * 3, roll() * 3]);
  }
}

export function dish(kit: Kit, name: PlateDish): THREE.Group {
  const m = kit.build();
  const own = (colour: string, roughness = 0.45) => kit.own(new THREE.MeshPhysicalMaterial({ color: colour, roughness, clearcoat: 0.5, clearcoatRoughness: 0.35 }));
  const bowl = BOWLS[name];
  if (bowl) {
    m.add("gold", turned([[0, 0], [0.2, 0], [0.32, 0.1], [0.37, 0.27], [0.385, 0.29], [0.355, 0.28], [0.3, 0.13], [0, 0.06]], 40)).add(own(bowl.food, 0.25), disc(0.34, 0.03, 36), [0, 0.21, 0]);
    const bits = own(bowl.bits, 0.35);
    const r = bowl.r ?? 0.075;
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const k = i === 6 ? 0 : 0.2;
      if (name === "paneer") m.add(bits, box(0.13, 0.1, 0.13, 0.02), [Math.cos(a) * k, 0.25, Math.sin(a) * k], [0.1, a, 0.1]);
      else m.add(bits, ball(r, 14), [Math.cos(a) * k, 0.23, Math.sin(a) * k], [0, a, 0], [1, name === "rosogolla" ? 1 : 0.75, name === "katla" ? 1.5 : 1]);
    }
    if (name !== "rosogolla" && name !== "doi") m.add("leaf", ball(0.05, 8), [0.04, 0.32, 0.02], [0, 0.6, 0.2], [1.6, 0.2, 0.7]).add("leaf", ball(0.05, 8), [-0.05, 0.31, 0.04], [0, -0.7, -0.2], [1.6, 0.2, 0.7]);
  } else if (name === "rice") mound(kit, m, "#FBF4E2", "#FFFFFF", 9);
  else if (name === "pulao") mound(kit, m, "#E8A91C", "#FFD75E", 17);
  else if (name === "radhaballabhi") {
    const puff = own("#DFA850", 0.55);
    m.add(puff, ball(0.34, 26), [-0.14, 0.09, 0], [0, 0, 0.05], [1, 0.3, 1]).add(puff, ball(0.34, 26), [0.16, 0.17, 0.05], [0.05, 0, -0.12], [1, 0.32, 1]);
  } else if (name === "papad") {
    m.add(own("#F1D893", 0.7), new THREE.CylinderGeometry(0.34, 0.34, 0.018, 36), [0, 0.12, 0], [0.12, 0, 0.08]);
    for (let i = 0; i < 12; i++) m.add("wood", ball(0.016, 6), [Math.cos(i * 2.2) * 0.026 * i, 0.135, Math.sin(i * 2.2) * 0.026 * i]);
  } else if (name === "fuchka") {
    const shell = own("#D6923C", 0.6);
    for (const [x, z] of [[-0.17, 0.08], [0.17, 0.08], [0, -0.2]] as const) m.add(shell, ball(0.17, 22), [x, 0.15, z]).add("leaf", ball(0.08, 12), [x, 0.27, z], [0, 0, 0], [1, 0.5, 1]);
  } else if (name === "reshmi") {
    const meat = own("#EBCB95", 0.5);
    for (const z of [-0.1, 0.12]) {
      m.add("wood", tube([[-0.55, 0.1, z], [0, 0.1, z], [0.55, 0.1, z]], 0.015, 4));
      for (let i = 0; i < 5; i++) m.add(i % 2 ? "marigold" : meat, box(0.16, 0.14, 0.15, 0.05), [-0.36 + i * 0.18, 0.11, z], [i * 0.5, 0, 0]);
    }
  } else {
    const corn = own("#DE6E26", 0.28);
    for (let i = 0; i < 7; i++) m.add(corn, new THREE.CapsuleGeometry(0.052, 0.24, 6, 12), [(i % 4) * 0.13 - 0.2, 0.07 + Math.floor(i / 4) * 0.1, (i % 3) * 0.07 - 0.07], [Math.PI / 2, 0, i * 0.7]);
    for (let i = 0; i < 5; i++) m.add("leaf", ball(0.04, 8), [Math.cos(i * 1.9) * 0.2, 0.2, Math.sin(i * 1.9) * 0.14], [0, i, 0], [1.5, 0.25, 0.7]);
  }
  return m.done();
}

/** Pixels the canvas stands out above the plate (the same as -top-28 in thali-view.tsx, less the margin below). */
const HEADROOM = 88;

/** Where a dish without a bowl lies, in the middle of the thali. */
const FREE: Partial<Record<PlateDish, readonly [number, number]>> = {
  rice: [-0.42, 0.05],
  pulao: [0.5, -0.05],
  radhaballabhi: [0.0, 0.78],
  papad: [0.9, 0.78],
  fuchka: [-0.95, 0.8],
  reshmi: [-0.32, 1.42],
  babycorn: [0.66, 1.36],
};

/** The brass thali on a banana leaf, empty. */
export function plate(kit: Kit): THREE.Group {
  const m = kit.build();
  const leaf = Array.from({ length: 160 }, (_, i) => {
    const a = (i / 160) * TAU;
    const nick = 1 - 0.05 * Math.max(0, Math.sin(a * 9 + 1)) ** 12 + 0.012 * Math.sin(a * 23);
    return [Math.cos(a) * 2.75 * nick, Math.sin(a) * 1.72 * nick] as [number, number];
  });
  m.add("leaf", slab(leaf, 0.012, 0.012, false), [0, -0.08, 0.05], [-Math.PI / 2, 0, 0.35]).add("leaf", tube([[-2.7, -0.055, 1.02], [0, -0.05, 0.05], [2.65, -0.055, -0.95]], 0.03));
  m.add("gold", turned([[0, 0], [1.6, 0], [1.86, 0.03], [1.97, 0.14], [2.03, 0.22], [2.06, 0.22], [2.0, 0.1], [1.9, -0.04], [0, -0.05]].reverse() as [number, number][], 96));
  // The floor is brushed, not polished: a mirror would only show the dark side of the room
  m.add(kit.own(new THREE.MeshStandardMaterial({ color: "#E9BC66", metalness: 0.72, roughness: 0.42 })), disc(1.88, 0.02, 96), [0, 0.004, 0]);
  m.around(24, (a, i) => m.add("brass", ball(0.05, 8), [Math.cos(a) * 1.1, 0.012, Math.sin(a) * 1.1], [0, -a, 0], [i % 2 ? 1.5 : 0.7, 0.18, i % 2 ? 0.6 : 0.7]));
  m.add("brass", hoop(1.02, 0.012, TAU, 96), [0, 0.012, 0], [Math.PI / 2, 0, 0]).add("gold", hoop(2.045, 0.03, TAU, 120), [0, 0.22, 0], [Math.PI / 2, 0, 0]);
  m.around(60, (a) => m.add("brass", ball(0.026, 8), [Math.cos(a) * 1.92, 0.125, Math.sin(a) * 1.92]));
  return m.done();
}

/** Where a dish stands: bowls along the rim, the rest in the middle. */
export function seat(name: PlateDish): readonly [number, number] {
  const bowl = BOWLS[name];
  if (!bowl) return FREE[name] ?? [0, 0];
  const a = -Math.PI * 1.02 + (bowl.at / 6) * Math.PI * 1.04;
  return [Math.cos(a) * 1.4, Math.sin(a) * 1.4];
}

export async function thaliStage(host: HTMLElement, names: readonly PlateDish[], options: Options): Promise<ThaliControls | null> {
  const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 40);
  const turning = { value: 0 };
  const dishes = new Map<PlateDish, { group: THREE.Group; there: boolean; state: { k: number; fall: number } }>();
  const table = new THREE.Group();
  const nudge = { y: 0 };
  const view = await mountView(
    host,
    async ({ kit, scene, pointer, small }) => {
      lights(scene, 4.2, small, 1.05);
      const shade = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(14, 14)), kit.own(new THREE.ShadowMaterial({ color: COLOURS.forest, opacity: 0.22 })));
      shade.rotation.x = -Math.PI / 2;
      shade.position.y = -0.12;
      shade.receiveShadow = true;
      scene.add(shade, table);
      table.add(plate(kit));
      for (const [i, name] of names.entries()) {
        const group = dish(kit, name);
        const [x, z] = seat(name);
        group.position.set(x, 0.02, z);
        group.visible = false;
        table.add(group);
        dishes.set(name, { group, there: false, state: { k: 0, fall: 1 } });
        if (i % 4 === 3) await breathe();
      }
      const ease = { x: 0, y: 0 };
      return {
        scene,
        camera,
        resize(next) {
          camera.aspect = next.w / next.h;
          camera.updateProjectionMatrix();
        },
        frame(time, dt) {
          ease.x = mix(ease.x, pointer.x, Math.min(1, dt * 3));
          ease.y = mix(ease.y, pointer.y, Math.min(1, dt * 3));
          const d = (10.6 * host.clientHeight) / Math.max(1, Math.min(host.clientHeight - HEADROOM, host.clientWidth));
          camera.position.set(ease.x * 0.9, d * 0.76 + ease.y * 0.4, d * 0.65);
          camera.lookAt(0, 0.05, 0.02);
          // The canvas reaches further up than the plate, so dishes can fall into it
          camera.setViewOffset(host.clientWidth, host.clientHeight, 0, -HEADROOM / 2, host.clientWidth, host.clientHeight);
          table.rotation.y = turning.value + Math.sin(time * 0.35) * 0.05;
          table.position.y = nudge.y;
          for (const { group, state } of dishes.values()) {
            group.visible = state.k > 0.01;
            group.scale.setScalar(Math.max(0.0001, state.k));
            group.position.y = 0.02 + state.fall * 1.9;
            group.rotation.z = state.fall * 0.5;
          }
        },
      };
    },
    { ...options, light: 0.95 },
  );
  if (!view) return null;
  return {
    serve(on, quick) {
      let order = 0;
      for (const [name, d] of dishes) {
        const there = on.includes(name);
        if (there === d.there) continue;
        d.there = there;
        gsap.killTweensOf(d.state);
        const delay = quick ? 0 : order++ * 0.12;
        if (there) {
          gsap.fromTo(d.state, { k: 0.5, fall: 1 }, { k: 1, duration: 0.25, delay, ease: "power2.out" });
          gsap.fromTo(d.state, { fall: 1 }, { fall: 0, duration: 0.75, delay, ease: "bounce.out", overwrite: false });
          gsap.fromTo(nudge, { y: 0 }, { y: -0.06, duration: 0.09, delay: delay + 0.27, yoyo: true, repeat: 1, ease: "power1.out" });
        } else gsap.to(d.state, { k: 0, fall: 0.6, duration: 0.3, delay: Math.min(delay, 0.3), ease: "power2.in" });
      }
    },
    turn(dx) {
      gsap.to(turning, { value: `+=${dx * 0.008}`, duration: 0.5, ease: "power2.out", overwrite: true });
    },
  };
}

/* ---------- How a booking goes: one object over each step (LP-10) ---------- */

export interface StepsStage {
  /** 0 to 1 for each step: how far it has come up. */
  show: (progress: number) => void;
}

/** One canvas over the list; every object stands where its step keeps an empty box for it. */
export async function stepsStage(host: HTMLElement, spots: { key: StepKey; el: HTMLElement }[], options: Options): Promise<StepsStage | null> {
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, -2000, 4000);
  let shown = 0;
  let places: { x: number; y: number; s: number }[] = [];
  const view = await mountView(
    host,
    async ({ kit, scene, pointer, small }) => {
      const key = lights(scene, 6, small, 1.05);
      key.castShadow = false;
      const models = spots.map(({ key: name }) => {
        const model = STEP_MODELS[name](kit);
        const holder = new THREE.Group();
        holder.add(model.group);
        model.group.position.y = -0.92;
        scene.add(holder);
        return { model, holder, on: 0 };
      });
      const ease = { x: 0, y: 0 };
      return {
        scene,
        camera,
        resize({ w, h }) {
          camera.right = w;
          camera.bottom = -h;
          camera.updateProjectionMatrix();
          const from = host.getBoundingClientRect();
          places = spots.map(({ el }) => {
            const r = el.getBoundingClientRect();
            return { x: r.left - from.left + r.width / 2, y: r.top - from.top + r.height / 2, s: Math.min(r.width, r.height) / 2.2 };
          });
        },
        frame(time, dt) {
          ease.x = mix(ease.x, pointer.x, Math.min(1, dt * 3));
          ease.y = mix(ease.y, pointer.y, Math.min(1, dt * 3));
          models.forEach((m, i) => {
            const place = places[i];
            if (!place) return;
            const goal = clamp01(shown * models.length - i + 0.35);
            m.on = mix(m.on, goal > 0.5 ? 1 : 0, Math.min(1, dt * 3.2));
            const k = smooth(m.on);
            m.holder.position.set(place.x, -place.y - (1 - k) * place.s * 0.35, 0);
            m.holder.scale.setScalar(Math.max(0.001, place.s * mix(0.35, 0.98, k)));
            m.holder.rotation.set(0.22 - ease.y * 0.12, -0.32 + ease.x * 0.35 + (1 - k) * -1.6 + Math.sin(time * 0.7 + i) * 0.06, 0);
            m.model.tick?.(time, k);
          });
        },
      };
    },
    { ...options, light: 0.95 },
  );
  if (!view) return null;
  return {
    show(progress) {
      shown = progress;
    },
  };
}
