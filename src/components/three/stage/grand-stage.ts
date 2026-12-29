import * as THREE from "three";
import { gsap } from "@/components/motion/gsap";
import type { ServiceKey } from "@/core/service-types";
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
const EDGE = 8.5;

/** Alpona, the white floor painting of Bengal, on the red floor of the stage. Original geometry. */
function alpona(size: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  const u = size / 2 / EDGE;
  c.fillStyle = "#74201C";
  c.fillRect(0, 0, size, size);
  c.translate(size / 2, size / 2);
  c.strokeStyle = c.fillStyle = "#F8EEDC";
  c.lineCap = "round";
  const ring = (r: number, w: number) => {
    c.lineWidth = w * u;
    c.beginPath();
    c.arc(0, 0, r * u, 0, TAU);
    c.stroke();
  };
  const each = (n: number, r: number, paint: (i: number) => void) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      c.rotate(a);
      c.translate(0, -r * u);
      paint(i);
      c.translate(0, r * u);
      c.rotate(-a);
    }
  };
  const petal = (w: number, h: number, filled: boolean) => {
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-w * u, -h * 0.35 * u, -w * 0.7 * u, -h * 0.8 * u, 0, -h * u);
    c.bezierCurveTo(w * 0.7 * u, -h * 0.8 * u, w * u, -h * 0.35 * u, 0, 0);
    if (filled) c.fill();
    else c.stroke();
  };
  const dot = (r: number, y = 0) => {
    c.beginPath();
    c.arc(0, -y * u, r * u, 0, TAU);
    c.fill();
  };
  ring(8.2, 0.05);
  ring(8.05, 0.025);
  c.lineWidth = 0.04 * u;
  each(72, 7.72, () => petal(0.13, 0.27, true));
  ring(7.66, 0.035);
  // A vine of curls between two rings
  c.lineWidth = 0.05 * u;
  each(36, 7.28, (i) => {
    const s = i % 2 ? 1 : -1;
    c.beginPath();
    c.arc(0, s * 0.03 * u, 0.2 * u, s > 0 ? 0.2 : Math.PI + 0.2, s > 0 ? Math.PI * 1.5 : Math.PI * 2.5);
    c.stroke();
    dot(0.05);
  });
  ring(6.95, 0.035);
  each(24, 4.2, (i) => {
    c.lineWidth = 0.045 * u;
    if (i % 2) {
      petal(0.42, 1.15, false);
      petal(0.2, 0.75, true);
      dot(0.07, 1.36);
    } else {
      dot(0.06, 0.4);
      dot(0.045, 0.68);
      dot(0.03, 0.9);
    }
  });
  ring(4.15, 0.04);
  ring(4.02, 0.02);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export interface GrandStage {
  /** 0 = the whole stage, 1 = close to the service in front */
  shot: { value: number };
  /** Turns the stage until service `i` stands in front. */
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
  let active = -1;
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
      const front = new THREE.SpotLight("#FFF0DC", 0, 26, 0.34, 0.75, 1.1);
      front.position.set(0.8, 9.5, RING + 6.5);
      front.target.position.set(0, 0.8, RING);
      scene.add(front, front.target, table);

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

      const middle = mandap(kit);
      middle.group.position.y = 0.01;
      const heart = new THREE.Group();
      heart.add(middle.group);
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
          const wide = aspect > 1.05;
          // Hand, then a slow turn of its own, only while the whole stage is seen
          if (!dragging) {
            turn.value += spin.value * dt;
            spin.value = mix(spin.value, s < 0.25 && intro.value > 0.6 ? -0.075 : 0, Math.min(1, dt * 2.2));
          }
          table.rotation.y = turn.value;

          const perHeight = 2 * Math.tan((camera.fov * Math.PI) / 360);
          const farAway = wide ? Math.max(16.8 / perHeight, 26.5 / (perHeight * aspect)) : 13.4 / (perHeight * aspect);
          const close = wide ? 5.1 / perHeight : Math.max(4.6 / (perHeight * aspect), 6.4 / perHeight);
          ease.x = mix(ease.x, pointer.x, Math.min(1, dt * 3));
          ease.y = mix(ease.y, pointer.y, Math.min(1, dt * 3));
          const lift = 0.3 + (1 - intro.value) * 0.32;
          sunk.set(ease.x * 1.6, 2.3 + farAway * lift + ease.y * 0.9, farAway * 0.955);
          aim.set(ease.x * 0.5, 1.7, RING + close);
          camera.position.set(mix(sunk.x, aim.x, s), mix(sunk.y, 2.35 + ease.y * 0.25, s), mix(sunk.z, aim.z, s));
          aim.set(0, mix(2.0, 1.12, s), mix(0, RING, s));
          camera.lookAt(aim);
          // Words stand on the left on wide screens; on phones above the stage, then below the object.
          const sx = wide ? mix(0.205, 0.2, s) : 0;
          const sy = wide ? mix(0.012, -0.03, s) : mix(0.2, -0.13, s);
          camera.setViewOffset(size.w, size.h, -sx * size.w, -sy * size.h, size.w, size.h);

          const fog = scene.fog as THREE.Fog;
          fog.near = mix(farAway + 5, close + 1.2, s);
          fog.far = mix(farAway + 30, close + 10.5, s);
          key.intensity = 2.5 * intro.light * mix(1, 0.62, s);
          front.intensity = 80 * s * intro.light;
          warm.intensity = 26 * intro.light * (1 + Math.sin(time * 5) * 0.03);
          middle.tick?.(time, 1);

          slots.forEach((slot, i) => {
            const chosen = i === active && s > 0.4;
            const goal = chosen || i === hovered ? 1 : mix(0.35, 0, s);
            slot.on.value = mix(slot.on.value, goal, Math.min(1, dt * 3.4));
            const rest = mix(1.12, 0.74, s);
            const grow = slot.grow.value * mix(rest, chosen ? 1.18 : 1.24, chosen ? smooth(slot.on.value) : i === hovered ? smooth(slot.on.value) * (1 - s) : 0);
            slot.holder.scale.setScalar(Math.max(0.0001, grow));
            slot.holder.position.y = 0.01 + slot.hop.y;
            slot.holder.rotation.y = slot.angle + slot.hop.spin + (chosen ? Math.sin(time * 0.6) * 0.28 : 0);
            slot.model.tick?.(time, slot.on.value);
          });

          strings.visible = wide;
          const run = Math.floor(time * 9);
          for (let i = 0; i < lamps.count; i++) lamps.setColorAt(i, tint.set("#FFD27A").multiplyScalar(((i + run) % 4 === 0 ? 1.7 : 0.42) * intro.light));
          if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
          for (const l of sky) {
            const k = (l.from + time * l.pace) % 1;
            l.g.position.set(l.x + Math.sin(time * 0.3 + l.x) * 0.6, -4 + k * (wide ? 22 : 13), l.z);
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
    gsap.killTweensOf([turn, spin, intro, ...slots.flatMap((s) => [s.hop, s.grow])]);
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
    focus(i) {
      if (i === active) return;
      active = i;
      if (i < 0) return;
      // The short way round
      const goal = -(i / n) * TAU;
      const now = turn.value;
      const to = now + Math.atan2(Math.sin(goal - now), Math.cos(goal - now));
      spin.value = 0;
      gsap.to(turn, { value: to, duration: 0.95, ease: "power3.inOut", overwrite: true });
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
      gsap.killTweensOf(turn);
      turn.value += (dx / size.w) * 3.4;
    },
    release(speed) {
      dragging = false;
      spin.value = THREE.MathUtils.clamp((speed / size.w) * 3.4, -3.2, 3.2);
    },
  };
}
