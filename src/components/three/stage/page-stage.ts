import * as THREE from "three";
import { gsap } from "@/components/motion/gsap";
import type { CastName, TopStage } from "@/components/site/stage/cast";
import { alpona } from "./alpona";
import { mandap } from "./event-models";
import { clamp01, hoop, type Kit, lathe, mix, type Model, smooth } from "./kit";
import { feast, letter, places } from "./page-models";
import { SERVICE_MODELS } from "./service-models";
import { STEP_MODELS } from "./step-models";
import { breathe, lights, mountView, type Size } from "./view";

/*
 * The top of the inner pages: one to three objects on a round plinth (`castStage`), or all services
 * passing by on a long red runner (`paradeStage`).
 */

const TAU = Math.PI * 2;
type Options = { onLost: () => void; signal: AbortSignal };

const OTHERS: Partial<Record<CastName, (kit: Kit) => Model>> = { feast, letter, places, quotation: STEP_MODELS.quotation, customise: STEP_MODELS.customise, mandap: (kit) => mandap(kit) };
export const castModel = (name: CastName, kit: Kit): Model => (OTHERS[name] ?? SERVICE_MODELS[name as keyof typeof SERVICE_MODELS] ?? SERVICE_MODELS.custom)(kit);

/** Sizes that make every object fill its place: most are two units tall, these are not. */
const SCALE: Partial<Record<CastName, number>> = { mandap: 0.44, feast: 0.76, letter: 0.92, places: 0.84 };

const PLACES: readonly (readonly (readonly [x: number, z: number, size: number])[])[] = [
  [[0, 0, 1.35]],
  [[-0.85, -0.2, 1.1], [1.1, 0.45, 0.85]],
  [[0, -0.6, 1.15], [-1.5, 0.65, 0.82], [1.5, 0.65, 0.82]],
];

interface Slot {
  model: Model;
  holder: THREE.Group;
  size: number;
  on: number;
  hop: { y: number; spin: number };
  grow: { value: number };
}

const slotOf = (model: Model, size: number): Slot => {
  const holder = new THREE.Group();
  holder.add(model.group);
  holder.scale.setScalar(0.0001);
  return { model, holder, size, on: 0.4, hop: { y: 0, spin: 0 }, grow: { value: 0 } };
};

function jump(slot: Slot | undefined) {
  if (!slot) return;
  gsap.killTweensOf(slot.hop);
  gsap.timeline().to(slot.hop, { y: 0.45, duration: 0.24, ease: "power2.out" }).to(slot.hop, { y: 0, duration: 0.55, ease: "bounce.out" });
  gsap.fromTo(slot.hop, { spin: 0 }, { spin: TAU, duration: 0.8, ease: "power2.inOut", onComplete: () => void (slot.hop.spin = 0) });
}

/** Which object a ray through a point of the canvas meets first. */
function finder(camera: THREE.Camera, size: () => Size, slots: readonly Slot[]) {
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const ball = new THREE.Sphere();
  const scale = new THREE.Vector3();
  const hit = new THREE.Vector3();
  return (x: number, y: number) => {
    const { w, h } = size();
    ray.setFromCamera(mouse.set((x / w) * 2 - 1, 1 - (y / h) * 2), camera);
    let best = -1;
    let nearest = Infinity;
    slots.forEach((slot, i) => {
      if (!slot.holder.visible) return;
      slot.holder.getWorldPosition(ball.center);
      slot.holder.getWorldScale(scale);
      ball.center.y += scale.x;
      ball.radius = 1.15 * scale.x;
      if (!ray.ray.intersectSphere(ball, hit)) return;
      const d = hit.distanceToSquared(camera.position);
      if (d < nearest) [nearest, best] = [d, i];
    });
    return best;
  };
}

function arrive(slots: readonly Slot[], options: Options, more: object[]) {
  const tween = gsap.to(
    slots.map((s) => s.grow),
    { value: 1, duration: 0.95, ease: "back.out(1.6)", stagger: 0.12, delay: 0.1 },
  );
  options.signal.addEventListener("abort", () => {
    tween.kill();
    gsap.killTweensOf([...slots.flatMap((s) => [s.hop, s.grow]), ...more]);
  });
}

/** `palettes`: the mandap wears these colours, one set after another. */
export async function castStage(host: HTMLElement, cast: readonly CastName[], palettes: readonly (readonly string[])[], options: Options): Promise<TopStage | null> {
  const names = cast.slice(0, 3);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 80);
  const slots: Slot[] = [];
  const turn = { value: -0.5 };
  const spin = { value: 0 };
  let dragging = false;
  let hovered = -1;
  let size: Size = { w: 1, h: 1 };
  let dressed: ReturnType<typeof mandap> | null = null;
  let look = 0;
  let change: gsap.core.Tween | undefined;
  const table = new THREE.Group();
  const dress = () => {
    if (!dressed || palettes.length < 2) return;
    const slot = slots[0]!;
    gsap.fromTo(slot.hop, { spin: 0 }, { spin: TAU, duration: 1.3, ease: "power2.inOut", onComplete: () => void (slot.hop.spin = 0) });
    change?.kill();
    change = gsap.delayedCall(0.6, () => dressed?.wear(palettes[(look = (look + 1) % palettes.length)]!));
  };
  const view = await mountView(
    host,
    async ({ kit, scene, pointer, small }) => {
      lights(scene, 5, small, 1.05);
      scene.add(table);
      const alone = names.length === 1;
      const R = alone ? (names[0] === "feast" ? 2.6 : names[0] === "places" ? 2.5 : names[0] === "letter" ? 2.3 : 2.0) : names.length === 2 ? 2.35 : 2.65;
      const floor = new THREE.Mesh(kit.own(new THREE.CircleGeometry(R - 0.05, 80)), kit.own(new THREE.MeshStandardMaterial({ map: kit.own(alpona(1024)), roughness: 0.62, metalness: 0.05 })));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      const base = kit.build();
      base.add("gold", hoop(R - 0.03, 0.04, TAU, 96), [0, 0, 0], [Math.PI / 2, 0, 0]).add("forest", lathe([[0, -0.3], [R + 0.02, -0.3], [R + 0.03, -0.26], [R + 0.03, -0.06], [R - 0.02, -0.02]], 96));
      base.add("gold", hoop(R + 0.03, 0.028, TAU, 96), [0, -0.29, 0], [Math.PI / 2, 0, 0]);
      table.add(floor, base.done());
      // Seen from above, the glow behind these two would be cut by the top of the canvas
      if (names[0] !== "feast" && names[0] !== "places") {
        const halo = kit.glow(R * 2.5, "#FFC98A", 0.12);
        halo.position.set(0, 0.9, -R);
        scene.add(halo);
      }
      await breathe();
      for (const [i, name] of names.entries()) {
        const model = name === "mandap" && palettes[0] ? (dressed = mandap(kit, palettes[0])) : castModel(name, kit);
        const [x, z, s] = PLACES[names.length - 1]![i]!;
        const slot = slotOf(model, s * (SCALE[name] ?? 1));
        slot.holder.position.set(x, 0.01, z);
        table.add(slot.holder);
        slots.push(slot);
        await breathe();
      }
      const ease = { x: 0, y: 0 };
      const tall = names[0] === "mandap" ? 5.4 : 4.6;
      return {
        scene,
        camera,
        resize(next) {
          size = next;
          camera.aspect = next.w / next.h;
          camera.updateProjectionMatrix();
        },
        frame(time, dt) {
          ease.x = mix(ease.x, pointer.x, Math.min(1, dt * 3));
          ease.y = mix(ease.y, pointer.y, Math.min(1, dt * 3));
          if (!dragging) {
            turn.value += spin.value * dt;
            spin.value = mix(spin.value, 0, Math.min(1, dt * 1.8));
          }
          // It turns a little as the page scrolls, and sways when left alone.
          table.rotation.y = turn.value + 0.5 + Math.sin(time * 0.45) * 0.28 + clamp01(window.scrollY / window.innerHeight) * 1.1;
          const per = 2 * Math.tan((camera.fov * Math.PI) / 360);
          const d = Math.max(tall / per, (R * 2 + 1) / (per * camera.aspect));
          const lift = names[0] === "feast" ? 0.62 : names[0] === "places" ? 0.5 : 0.27;
          const high = tall * 0.28 + d * lift;
          const far = d * Math.sqrt(1 - lift * lift);
          // The front edge of the plinth always stands just above the bottom of the canvas.
          const down = Math.atan2(high + 0.32, far - R - 0.05) - (camera.fov * 0.455 * Math.PI) / 180;
          camera.position.set(ease.x * 0.7, high + ease.y * 0.3, far);
          camera.lookAt(0, high - far * Math.tan(down), 0);
          slots.forEach((slot, i) => {
            slot.on = mix(slot.on, i === hovered || alone ? 1 : 0.55, Math.min(1, dt * 3));
            slot.holder.scale.setScalar(Math.max(0.0001, slot.size * slot.grow.value * (i === hovered && !alone ? 1 + 0.08 * smooth(slot.on) : 1)));
            slot.holder.position.y = 0.01 + slot.hop.y;
            slot.holder.rotation.y = slot.hop.spin;
            slot.model.tick?.(time, slot.on);
          });
        },
      };
    },
    { ...options, light: 0.8 },
  );
  if (!view) return null;
  arrive(slots, options, [turn]);
  options.signal.addEventListener("abort", () => void change?.kill());
  if (dressed && palettes.length > 1) {
    const timer = setInterval(() => document.hidden || dress(), 3600);
    options.signal.addEventListener("abort", () => {
      clearInterval(timer);
    });
  }
  return {
    drag(dx) {
      dragging = true;
      turn.value += (dx / size.w) * 4;
    },
    release(speed) {
      dragging = false;
      spin.value = THREE.MathUtils.clamp((speed / size.w) * 4, -4, 4);
    },
    at: finder(camera, () => size, slots),
    hover(i) {
      hovered = i;
    },
    poke(i) {
      if (dressed && palettes.length > 1) dress();
      else jump(slots[i]);
    },
  };
}

/* ---------- Every service on a long red runner ---------- */

const STEP = 2.9;

/** One piece of the runner: a flower, a vine and a border, joined end to end. */
function runner(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#74201C";
  c.fillRect(0, 0, 512, 512);
  c.fillStyle = c.strokeStyle = "#F8EEDC";
  c.lineCap = "round";
  for (const y of [22, 490]) c.fillRect(0, y - 3, 512, 6);
  for (const y of [40, 472]) c.fillRect(0, y - 1.5, 512, 3);
  for (let i = 0; i < 16; i++) {
    for (const y of [62, 450]) {
      c.beginPath();
      c.ellipse(16 + i * 32, y, 5, 13, 0, 0, TAU);
      c.fill();
    }
  }
  c.lineWidth = 5;
  for (let i = 0; i < 8; i++) {
    for (const [y, s] of [[104, 1], [408, -1]] as const) {
      c.beginPath();
      c.arc(32 + i * 64, y, 17, i % 2 ? 0 : Math.PI, i % 2 ? Math.PI * 1.5 * s : Math.PI + Math.PI * 1.5 * s, s < 0);
      c.stroke();
    }
  }
  // A flower between two objects, half on each side of the seam
  for (const x of [0, 512]) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      c.beginPath();
      c.ellipse(x + Math.cos(a) * 58, 256 + Math.sin(a) * 58, 28, k % 2 ? 7 : 12, a, 0, TAU);
      if (k % 2) c.fill();
      else c.stroke();
    }
    c.beginPath();
    c.arc(x, 256, 14, 0, TAU);
    c.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** `place` puts the name of object `i` at a point of the canvas; `near` is 1 in the middle and 0 at the sides. */
export async function paradeStage(host: HTMLElement, names: readonly CastName[], place: (i: number, x: number, y: number, near: number) => void, options: Options): Promise<TopStage | null> {
  const camera = new THREE.PerspectiveCamera(24, 1, 0.5, 80);
  const slots: Slot[] = [];
  const along = { value: 0, speed: 0 };
  const length = Math.max(names.length, 1) * STEP;
  let dragging = false;
  let hovered = -1;
  let size: Size = { w: 1, h: 1 };
  let perPixel = 0.01;
  const view = await mountView(
    host,
    async ({ kit, scene, pointer, small }) => {
      const key = lights(scene, 8, small, 1.05);
      key.shadow.camera.far = 40;
      const map = kit.own(runner());
      const long = 30;
      map.repeat.x = long / STEP;
      const floor = new THREE.Mesh(kit.own(new THREE.PlaneGeometry(long, 2.9)), kit.own(new THREE.MeshStandardMaterial({ map, roughness: 0.65, metalness: 0.05 })));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      const edge = kit.build();
      edge.add("forest", new THREE.BoxGeometry(long, 0.26, 2.96), [0, -0.14, 0]);
      for (const y of [0, -0.27]) edge.add("gold", new THREE.CylinderGeometry(0.032, 0.032, long, 10), [0, y, 1.48], [0, 0, Math.PI / 2]);
      scene.add(floor, edge.done());
      await breathe();
      for (const [i, name] of names.entries()) {
        const slot = slotOf(castModel(name, kit), SCALE[name] ?? 1);
        scene.add(slot.holder);
        slots.push(slot);
        if (i % 2) await breathe();
      }
      const ease = { x: 0, y: 0 };
      const spot = new THREE.Vector3();
      return {
        scene,
        camera,
        resize(next) {
          size = next;
          camera.aspect = next.w / next.h;
          camera.updateProjectionMatrix();
        },
        frame(time, dt) {
          ease.x = mix(ease.x, pointer.x, Math.min(1, dt * 3));
          ease.y = mix(ease.y, pointer.y, Math.min(1, dt * 3));
          if (!dragging) {
            along.value += along.speed * dt;
            along.speed = mix(along.speed, hovered < 0 ? 0.32 : 0, Math.min(1, dt * 1.6));
          }
          const per = 2 * Math.tan((camera.fov * Math.PI) / 360);
          const d = 4.35 / per;
          perPixel = (per * d * camera.aspect) / size.w;
          camera.position.set(ease.x * 0.5, 2.9 + ease.y * 0.25, d);
          camera.lookAt(ease.x * 0.15, 0.78, 0);
          map.offset.x = ((along.value / STEP) % 1) + 0.5 - ((long / STEP / 2) % 1);
          const half = (perPixel * size.w) / 2;
          slots.forEach((slot, i) => {
            const x = ((((i * STEP - along.value + length / 2) % length) + length) % length) - length / 2;
            const near = 1 - clamp01(Math.abs(x) / Math.max(1, half));
            slot.holder.visible = Math.abs(x) < half * 1.25 + STEP;
            slot.on = mix(slot.on, i === hovered ? 1 : near > 0.72 ? 0.8 : 0.35, Math.min(1, dt * 3));
            slot.holder.position.set(x, 0.01 + slot.hop.y, 0);
            slot.holder.rotation.y = slot.hop.spin - (x / Math.max(1, half)) * 0.45 + ease.x * 0.2;
            slot.holder.scale.setScalar(Math.max(0.0001, slot.size * slot.grow.value * (1 + (i === hovered ? 0.1 : 0) * smooth(slot.on))));
            if (slot.holder.visible) slot.model.tick?.(time, slot.on);
            spot.set(x, -0.42, 1.5).project(camera);
            place(i, ((spot.x + 1) / 2) * size.w, ((1 - spot.y) / 2) * size.h, slot.holder.visible ? near : 0);
          });
        },
      };
    },
    { ...options, light: 0.8 },
  );
  if (!view) return null;
  arrive(slots, options, [along]);
  return {
    drag(dx) {
      dragging = true;
      along.value -= dx * perPixel;
    },
    release(speed) {
      dragging = false;
      along.speed = THREE.MathUtils.clamp(-speed * perPixel, -14, 14);
    },
    at: finder(camera, () => size, slots),
    hover(i) {
      hovered = i;
    },
    poke: (i) => jump(slots[i]),
  };
}
