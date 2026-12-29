import * as THREE from "three";
import { gsap } from "@/components/motion/gsap";
import type { Room } from "@/components/site/landing/layout";
import type { ServiceKey } from "@/core/service-types";
import { alpona, EDGE } from "./alpona";
import { mandap } from "./event-models";
import { clamp01, COLOURS, dice, disc, hoop, lathe, mix, type Model, smooth, type V3 } from "./kit";
import { SERVICE_MODELS } from "./service-models";
import { breathe, lights, melted, mountView, type Size, type View } from "./view";

/*
 * The first screen: a round stage that turns, with a mandap in the middle and one object for every
 * service around it. The same stage then turns each service to the front (LP-01, LP-02).
 */

const TAU = Math.PI * 2;
const RING = 6.5;
/** How quickly the stage follows: higher is quicker. */
const PULL = 7;

export interface GrandStage {
  /** 0 = the whole stage, 1 = close to the service in front */
  shot: { value: number };
  /** The words stand beside the stage, or above and below it, where they leave this room. */
  fit: (words: "side" | { whole: Room; near: Room }) => void;
  /** Turns the stage until service `i` stands in front; 1.5 is halfway from the second to the third, -1 is none. */
  focus: (i: number) => void;
  /** The service under a point of the screen, or -1. */
  at: (x: number, y: number) => number;
  hover: (i: number) => void;
  /** Turned by hand. */
  drag: (dx: number) => void;
  release: (speed: number) => void;
  /** A small jump, as an answer to a tap. */
  poke: (i: number) => void;
  view: View;
}

export async function grandStage(host: HTMLElement, keys: (ServiceKey | null)[], options: { onLost: () => void; signal: AbortSignal }): Promise<GrandStage | null> {
  const n = Math.max(1, keys.length);
  const shot = { value: 0 };
  const turn = { value: 0.35 };
  const spin = { value: 0 };
  const intro = { value: 0, light: 0 };
  let front = -1;
  let side = true;
  let whole: Room = [0.45, 0.95];
  let near: Room = [0.2, 0.65];
  let hovered = -1;
  let dragging = false;
  let size: Size = { w: 1, h: 1 };
  const slots: { model: Model; holder: THREE.Group; on: { value: number }; hop: { y: number; spin: number }; grow: { value: number }; angle: number }[] = [];
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 120);
  const table = new THREE.Group();
  const tweens: gsap.core.Animation[] = [];

  const view = await mountView(
    host,
    async ({ kit, scene, pointer, small }) => {
      const far = melted(COLOURS.forest);
      scene.fog = new THREE.Fog(far, 30, 60);
      const key = lights(scene, 11, small);
      const spot = new THREE.SpotLight("#FFF0DC", 0, 26, 0.34, 0.75, 1.1);
      spot.position.set(0.8, 9.5, RING + 6.5);
      spot.target.position.set(0, 0.8, RING);
      scene.add(spot, spot.target, table);

      // The stage itself
      const map = kit.own(alpona(small ? 1024 : 2048));
      const floor = new THREE.Mesh(kit.own(new THREE.CircleGeometry(EDGE - 0.12, 96)), kit.own(new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.05 })));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      const base = kit.build();
      base.add("gold", hoop(EDGE - 0.1, 0.09, TAU, 128), [0, 0, 0], [Math.PI / 2, 0, 0]);
      base.add("forest", lathe([[EDGE - 0.02, -0.75], [EDGE + 0.02, -0.7], [EDGE + 0.02, -0.12], [EDGE - 0.08, -0.04]], 128)).add("gold", hoop(EDGE + 0.02, 0.05, TAU, 128), [0, -0.7, 0], [Math.PI / 2, 0, 0]);
      base.add("alta", disc(EDGE + 0.5, 0.3, 128), [0, -0.92, 0]).add("gold", hoop(EDGE + 0.5, 0.04, TAU, 128), [0, -0.78, 0], [Math.PI / 2, 0, 0]);
      table.add(floor, base.done());

      // Lamps along the edge, running round like the lights of a pandal
      const lamps = new THREE.InstancedMesh(kit.own(new THREE.SphereGeometry(0.095, 12, 8)), kit.own(new THREE.MeshBasicMaterial({ color: "#FFFFFF" })), 84);
      const place = new THREE.Matrix4();
      const tint = new THREE.Color();
      for (let i = 0; i < lamps.count; i++) {
        const a = (i / lamps.count) * TAU;
        lamps.setMatrixAt(i, place.makeTranslation(Math.cos(a) * (EDGE + 0.05), -0.4, Math.sin(a) * (EDGE + 0.05)));
        lamps.setColorAt(i, tint.set("#FFD27A"));
      }
      table.add(lamps);
      await breathe();

      const pavilion = mandap(kit);
      pavilion.group.position.y = 0.01;
      const heart = new THREE.Group();
      heart.add(pavilion.group);
      table.add(heart);
      const warm = new THREE.PointLight("#FFB45A", 26, 9, 1.6);
      warm.position.y = 2.7;
      heart.add(warm);
      await breathe();

      for (const [i, name] of keys.entries()) {
        const model = SERVICE_MODELS[name ?? "custom"](kit);
        const holder = new THREE.Group();
        const angle = (i / n) * TAU;
        holder.position.set(Math.sin(angle) * RING, 0.01, Math.cos(angle) * RING);
        holder.rotation.y = angle;
        holder.add(model.group);
        holder.scale.setScalar(0.0001);
        table.add(holder);
        slots.push({ model, holder, on: { value: 0.35 }, hop: { y: 0, spin: 0 }, grow: { value: 0 }, angle });
        if (i % 2) await breathe();
      }

      // Strings of light from the mandap out over the guests
      const beads: V3[] = [];
      // To the back and to the right only: the words stand on the left.
      for (let s = 0; s < 7; s++) {
        const a = -2.05 + s * 0.48;
        for (let j = 1; j <= 26; j++) {
          const k = j / 26;
          beads.push([Math.cos(a) * k * 15, 6 + k * 3.6 - Math.sin(k * Math.PI) * 2.1, Math.sin(a) * k * 15]);
        }
      }
      const strings = new THREE.InstancedMesh(kit.own(new THREE.SphereGeometry(0.055, 8, 6)), kit.mat.bulb, beads.length);
      beads.forEach((b, i) => strings.setMatrixAt(i, place.makeTranslation(...b)));
      scene.add(strings);

      // Sky lanterns going up behind the stage
      const roll = dice(41);
      const paper = kit.own(new THREE.MeshBasicMaterial({ color: "#FFB057", fog: true }));
      const skin = kit.own(lathe([[0.2, 0], [0.34, 0.5], [0.36, 0.74], [0.2, 0.92], [0, 0.96]], 18));
      const sky = Array.from({ length: small ? 9 : 16 }, () => {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(skin, paper));
        const halo = kit.glow(2.2, "#FF9A3C", 0.4);
        halo.position.y = 0.4;
        g.add(halo);
        scene.add(g);
        return { g, x: small ? (roll() - 0.5) * 22 : 1 + roll() * 17, z: -7 - roll() * 13, from: roll(), pace: 0.018 + roll() * 0.02, size: 0.7 + roll() * 0.7 };
      });

      const sunk = new THREE.Vector3();
      const aim = new THREE.Vector3();
      const ease = { x: 0, y: 0 };

      return {
        scene,
        camera,
        resize(next) {
          size = next;
          camera.aspect = next.w / next.h;
        },
        frame(time, dt) {
          const s = smooth(shot.value);
          const aspect = size.w / size.h;
          // Hand, then a slow turn of its own, only while the whole stage is seen
          if (!dragging) {
            if (front >= 0) {
              // Pulled to the service in front like by a spring that never swings over
              const off = -(front / n) * TAU - turn.value;
              spin.value += (PULL * PULL * Math.atan2(Math.sin(off), Math.cos(off)) - 2 * PULL * spin.value) * dt;
            } else spin.value = mix(spin.value, s < 0.25 && intro.value > 0.6 ? -0.075 : 0, Math.min(1, dt * 2.2));
            turn.value += spin.value * dt;
          }
          table.rotation.y = turn.value;

          const perHeight = 2 * Math.tan((camera.fov * Math.PI) / 360);
          const free = (room: Room) => perHeight * Math.max(0.28, room[1] - room[0]);
          const middle = (room: Room) => (room[0] + room[1]) / 2 - 0.5;
          const farAway = side ? Math.max((aspect > 2 ? 13.4 : 16.8) / perHeight, 26.5 / (perHeight * aspect)) : Math.max(13.4 / (perHeight * aspect), 10.4 / free(whole));
          const close = side ? 5.1 / perHeight : Math.max(4.6 / (perHeight * aspect), 3.2 / free(near));
          ease.x = mix(ease.x, pointer.x, Math.min(1, dt * 3));
          ease.y = mix(ease.y, pointer.y, Math.min(1, dt * 3));
          const lift = 0.3 + (1 - intro.value) * 0.32;
          sunk.set(ease.x * 1.6, 2.3 + farAway * lift + ease.y * 0.9, farAway * 0.955);
          aim.set(ease.x * 0.5, 1.7, RING + close);
          camera.position.set(mix(sunk.x, aim.x, s), mix(sunk.y, 2.35 + ease.y * 0.25, s), mix(sunk.z, aim.z, s));
          aim.set(0, mix(2.0, 1.12, s), mix(0, RING, s));
          camera.lookAt(aim);
          // Words on the left, or else above the stage and later around the object: it stands in the middle of the rest.
          const sx = side ? mix(0.205, 0.2, s) : 0;
          const sy = side ? mix(0.012, -0.03, s) : mix(middle(whole) - 1.6 / (perHeight * farAway), middle(near), s);
          camera.setViewOffset(size.w, size.h, -sx * size.w, -sy * size.h, size.w, size.h);

          const fog = scene.fog as THREE.Fog;
          fog.near = mix(farAway + 5, close + 1.2, s);
          fog.far = mix(farAway + 30, close + 10.5, s);
          key.intensity = 2.5 * intro.light * mix(1, 0.62, s);
          spot.intensity = 80 * s * intro.light;
          warm.intensity = 26 * intro.light * (1 + Math.sin(time * 5) * 0.03);
          pavilion.tick?.(time, 1);

          slots.forEach((slot, i) => {
            const chosen = i === Math.round(front) && s > 0.4;
            const goal = chosen || i === hovered ? 1 : mix(0.35, 0, s);
            slot.on.value = mix(slot.on.value, goal, Math.min(1, dt * 3.4));
            const rest = mix(1.12, 0.74, s);
            const grow = slot.grow.value * mix(rest, chosen ? 1.18 : 1.24, chosen ? smooth(slot.on.value) : i === hovered ? smooth(slot.on.value) * (1 - s) : 0);
            slot.holder.scale.setScalar(Math.max(0.0001, grow));
            slot.holder.position.y = 0.01 + slot.hop.y;
            slot.holder.rotation.y = slot.angle + slot.hop.spin + (chosen ? Math.sin(time * 0.6) * 0.28 : 0);
            slot.model.tick?.(time, slot.on.value);
          });

          strings.visible = side;
          const run = Math.floor(time * 9);
          for (let i = 0; i < lamps.count; i++) lamps.setColorAt(i, tint.set("#FFD27A").multiplyScalar(((i + run) % 4 === 0 ? 1.7 : 0.42) * intro.light));
          if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
          for (const l of sky) {
            const k = (l.from + time * l.pace) % 1;
            l.g.position.set(l.x + Math.sin(time * 0.3 + l.x) * 0.6, -4 + k * (side ? 22 : 13), l.z);
            l.g.scale.setScalar(l.size * intro.light * clamp01((1 - k) * 5));
          }
        },
      };
    },
    { ...options, light: 0.7 },
  );
  if (!view) return null;

  // The lamps go on, the camera comes down, and one object after another takes its place.
  tweens.push(
    gsap.to(intro, { light: 1, duration: 1.1, ease: "power2.out" }),
    gsap.to(intro, { value: 1, duration: 2.4, ease: "power3.out" }),
    gsap.to(
      slots.map((s) => s.grow),
      { value: 1, duration: 0.9, ease: "back.out(1.7)", stagger: 0.07, delay: 0.25 },
    ),
  );
  options.signal.addEventListener("abort", () => {
    for (const t of tweens) t.kill();
    gsap.killTweensOf([intro, ...slots.flatMap((s) => [s.hop, s.grow])]);
  });

  const poke = (i: number) => {
    const hop = slots[i]?.hop;
    if (!hop) return;
    gsap.killTweensOf(hop);
    gsap.timeline().to(hop, { y: 0.55, duration: 0.24, ease: "power2.out" }).to(hop, { y: 0, duration: 0.55, ease: "bounce.out" });
    gsap.fromTo(hop, { spin: 0 }, { spin: TAU, duration: 0.8, ease: "power2.inOut", onComplete: () => void (hop.spin = 0) });
  };

  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const ballOf = new THREE.Sphere();
  const hit = new THREE.Vector3();
  return {
    shot,
    view,
    poke,
    fit(words) {
      side = words === "side";
      if (words !== "side") ({ whole, near } = words);
    },
    focus(i) {
      front = i;
    },
    at(x, y) {
      mouse.set((x / size.w) * 2 - 1, 1 - (y / size.h) * 2);
      ray.setFromCamera(mouse, camera);
      let best = -1;
      let nearest = Infinity;
      slots.forEach((slot, i) => {
        slot.holder.getWorldPosition(ballOf.center);
        ballOf.center.y += 1.05 * slot.holder.scale.x;
        ballOf.radius = 1.12 * slot.holder.scale.x;
        if (!ray.ray.intersectSphere(ballOf, hit)) return;
        const d = hit.distanceTo(camera.position);
        if (d < nearest) {
          nearest = d;
          best = i;
        }
      });
      return best;
    },
    hover(i) {
      hovered = i;
    },
    drag(dx) {
      dragging = true;
      turn.value += (dx / size.w) * 3.4;
    },
    release(speed) {
      dragging = false;
      spin.value = THREE.MathUtils.clamp((speed / size.w) * 3.4, -3.2, 3.2);
    },
  };
}
