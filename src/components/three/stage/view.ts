import * as THREE from "three";
import { gsap } from "@/components/motion/gsap";
import { Kit, roomLight } from "./kit";

/*
 * One 3D picture on the page: a canvas in `host`, drawn only while it is on screen and the tab is
 * open. When a device cannot keep up, the picture gets coarser before it gets slow.
 */

export interface Size {
  w: number;
  h: number;
}

export interface Scenery {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  frame: (time: number, dt: number) => void;
  resize: (size: Size) => void;
  dispose?: () => void;
}

export interface View {
  /** pointer over the window, -1 to 1, y up; 0 on touch screens */
  pointer: { x: number; y: number };
  /** draw the next frame even if off screen (used for pictures) */
  destroy: () => void;
}

/** The colour that comes out of the tone mapping as `css`, so far things melt into the page. */
export function melted(css: string): THREE.Color {
  const c = new THREE.Color(css);
  const least = Math.min(c.r, c.g, c.b);
  const before = least < 0.04 ? Math.sqrt(least / 6.25) : least + 0.04;
  const lift = before - least;
  return new THREE.Color(c.r + lift, c.g + lift, c.b + lift);
}

/** Lets the browser paint and answer between two pieces of work. */
export const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function mountView(
  host: HTMLElement,
  make: (tools: { kit: Kit; scene: THREE.Scene; pointer: View["pointer"]; small: boolean }) => Promise<Scenery> | Scenery,
  options: { onLost: () => void; light?: number; margin?: string; signal: AbortSignal },
): Promise<View | null> {
  const small = window.innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%";
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let ratio = Math.min(window.devicePixelRatio || 1, small ? 1.6 : 1.75);
  renderer.setPixelRatio(ratio);

  const scene = new THREE.Scene();
  const kit = new Kit();
  const undoLight = roomLight(renderer, scene, options.light ?? 0.75);
  const pointer = { x: 0, y: 0 };
  let scenery: Scenery | null = null;
  let ended = false;
  const undo: (() => void)[] = [];

  const destroy = () => {
    if (ended) return;
    ended = true;
    for (const u of undo) u();
    scenery?.dispose?.();
    undoLight();
    kit.dispose();
    renderer.dispose();
    canvas.remove();
  };
  options.signal.addEventListener("abort", destroy, { once: true });

  scenery = await make({ kit, scene, pointer, small });
  if (options.signal.aborted) {
    scenery.dispose?.();
    return null;
  }
  const { camera, frame, resize } = scenery;

  const fit = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    resize({ w, h });
  };
  host.append(canvas);
  fit();
  await renderer.compileAsync(scene, camera).catch(() => {});
  if (options.signal.aborted) return null;

  let seen = true;
  let start = -1;
  let slow = 0;
  let count = 0;
  const draw = (time: number, delta: number) => {
    if (!seen || document.hidden) return;
    if (start < 0) start = time;
    frame(time - start, Math.min(delta / 1000, 0.05));
    renderer.render(scene, camera);
    // Every 45 frames: if most were slow, draw fewer points, and at last no shadows.
    if (delta < 250) {
      count++;
      if (delta > 27) slow++;
    }
    if (count >= 45) {
      if (slow > 27) {
        if (ratio > 1) {
          ratio = Math.max(1, ratio - 0.35);
          renderer.setPixelRatio(ratio);
          fit();
        } else if (renderer.shadowMap.autoUpdate) {
          renderer.shadowMap.autoUpdate = false;
        }
      }
      count = slow = 0;
    }
  };
  gsap.ticker.add(draw);
  undo.push(() => gsap.ticker.remove(draw));

  const watch = new IntersectionObserver(([e]) => (seen = e?.isIntersecting ?? true), { rootMargin: options.margin ?? "80px" });
  watch.observe(host);
  // A new size empties the canvas: draw again before the browser paints, or the picture would blink.
  const size = new ResizeObserver(() => {
    fit();
    if (seen && start >= 0) renderer.render(scene, camera);
  });
  size.observe(host);
  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = 1 - (e.clientY / window.innerHeight) * 2;
  };
  window.addEventListener("pointermove", move, { passive: true });
  const lost = (e: Event) => {
    e.preventDefault();
    if (!ended) options.onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);
  undo.push(
    () => watch.disconnect(),
    () => size.disconnect(),
    () => window.removeEventListener("pointermove", move),
    () => canvas.removeEventListener("webglcontextlost", lost),
  );
  return { pointer, destroy };
}

/** Sun, sky and a warm light from the front, the same in every scene. */
export function lights(scene: THREE.Scene, reach: number, small: boolean, strength = 1): THREE.DirectionalLight {
  const key = new THREE.DirectionalLight("#FFEFD2", 2.5 * strength);
  key.position.set(-0.55 * reach, 1.35 * reach, 1.05 * reach);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(small ? 1024 : 2048);
  key.shadow.radius = 4;
  key.shadow.normalBias = 0.035;
  key.shadow.bias = -0.0002;
  const c = key.shadow.camera;
  c.left = c.bottom = -reach;
  c.right = c.top = reach;
  c.near = 0.1;
  c.far = reach * 4;
  scene.add(key, key.target, new THREE.HemisphereLight("#FFF4DE", "#2D5A49", 0.65 * strength));
  return key;
}
