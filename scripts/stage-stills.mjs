/**
 * node scripts/stage-stills.mjs                  writes public/stage/*.avif and *.webp
 * node scripts/stage-stills.mjs feast,letter     only these
 * node scripts/stage-stills.mjs sheet out.png    writes one picture with every object, to look at
 *
 * Draws every 3D object of the landing page once, from the same code the page uses. The pictures are
 * for visitors whose device does not draw 3D, who asked for less motion or who save data, and for
 * service cards without a photo. Run it again after changing src/components/three/stage.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("tsx/package.json"))("esbuild");
const sheet = process.argv[2] === "sheet" ? (process.argv[3] ?? "sheet.png") : null;
const only = (sheet ? process.argv[4] : process.argv[2])?.split(",");

const entry = `
import * as THREE from "three";
import { Kit, roomLight } from "@/components/three/stage/kit";
import { SERVICE_MODELS } from "@/components/three/stage/service-models";
import { EVENT_MODELS, mandap } from "@/components/three/stage/event-models";
import { STEP_MODELS } from "@/components/three/stage/step-models";
import { feast, letter, places } from "@/components/three/stage/page-models";
import { THEMES } from "@/modules/themes/seed";
import { grandStage } from "@/components/three/stage/grand-stage";
import { SERVICE_KEYS } from "@/core/service-types";
export async function whole() {
  document.body.style.cssText = "margin:0;background:#123D32";
  const host = document.createElement("div");
  host.style.cssText = "width:2400px;height:1200px";
  document.body.append(host);
  await grandStage(host, [...SERVICE_KEYS], { onLost() {}, signal: new AbortController().signal });
}
const all = { ...SERVICE_MODELS, ...EVENT_MODELS, ...STEP_MODELS, feast, letter, places, mandap: (kit) => mandap(kit) };
// The mandap in the colours of each starting theme, for the cards on the themes page
for (const theme of THEMES) all["theme-" + theme.slug] = (kit) => mandap(kit, theme.palette.map((c) => c.hex));
// These two begin with things falling into place, so they are drawn later
const LATER = { feast: 6, places: 6 };
export const names = Object.keys(all);
let shared;
/** One renderer and one set of materials for all pictures: setting them up is the slow part. */
function studio(size) {
  if (shared) return shared;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  roomLight(renderer, scene, 0.75);
  const key = new THREE.DirectionalLight("#FFF0D6", 2.6);
  key.position.set(-3, 6, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = 0.03;
  const c = key.shadow.camera; c.left = c.bottom = -5; c.right = c.top = 7;
  scene.add(key, new THREE.HemisphereLight("#FFF6E4", "#2D5A49", 0.7));
  shared = { renderer, scene, kit: new Kit() };
  return shared;
}
export function draw(name, size) {
  const { renderer, scene, kit } = studio(size);
  const model = all[name](kit);
  scene.add(model.group);
  model.tick?.(LATER[name] ?? 1.24, 1);
  const box = new THREE.Box3();
  model.group.updateMatrixWorld(true);
  model.group.traverse((o) => { if (o.isMesh && !(o.material.transparent)) box.expandByObject(o); });
  const s = box.getBoundingSphere(new THREE.Sphere());
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  const d = (s.radius * 0.98) / Math.sin((13 * Math.PI) / 180);
  cam.position.set(s.center.x + d * 0.22, s.center.y + d * (name === "feast" ? 0.72 : 0.24), s.center.z + d * (name === "feast" ? 0.66 : 0.94));
  cam.lookAt(s.center);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL("image/png");
  const calls = renderer.info.render.calls, triangles = renderer.info.render.triangles;
  scene.remove(model.group);
  return { url, calls, triangles };
}
`;

const { outputFiles } = await build({
  stdin: { contents: entry, resolveDir: process.cwd(), loader: "ts" },
  bundle: true,
  write: false,
  format: "iife",
  globalName: "stage",
  define: { "process.env.NODE_ENV": "\"production\"" },
  jsx: "automatic",
  alias: { "@": path.resolve("src") },
  logLevel: "error",
});

const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("console", (m) => m.type() === "error" && console.log(m.text()));
page.on("pageerror", (e) => console.log(e.message));
await page.addScriptTag({ content: outputFiles[0].text });
setTimeout(() => {
  console.error("Took too long, stopped.");
  process.exit(2);
}, 60_000).unref();
const names = (await page.evaluate(() => stage.names)).filter((n) => !only || only.includes(n));
const size = sheet ? 420 : 960;
const drawn = [];
for (const name of names) {
  const { url, calls, triangles } = await page.evaluate(([n, s]) => stage.draw(n, s), [name, size]);
  console.log(`${name.padEnd(26)} ${String(calls).padStart(3)} draw calls (with shadows) ${String(triangles).padStart(7)} triangles`);
  drawn.push({ name, png: Buffer.from(url.split(",")[1], "base64") });
}
let hero = null;
if (!sheet && (!only || only.includes("hero"))) {
  await page.setViewportSize({ width: 2400, height: 1200 });
  await page.evaluate(() => stage.whole());
  await page.waitForTimeout(6000); // the objects take their places
  hero = await page.screenshot({ clip: { x: 960, y: 0, width: 1440, height: 1200 } });
}
await browser.close();

if (sheet) {
  const cols = Math.min(5, names.length);
  await sharp({ create: { width: cols * size, height: Math.ceil(names.length / cols) * size, channels: 3, background: "#123D32" } })
    .composite(drawn.map(({ png }, i) => ({ input: png, left: (i % cols) * size, top: Math.floor(i / cols) * size })))
    .png()
    .toFile(sheet);
} else {
  await mkdir("public/stage", { recursive: true });
  if (hero) await Promise.all([
    sharp(hero).resize(720).avif({ quality: 55 }).toFile("public/stage/hero-720.avif"),
    sharp(hero).avif({ quality: 52 }).toFile("public/stage/hero-1440.avif"),
    sharp(hero).resize(1080).webp({ quality: 78 }).toFile("public/stage/hero-1080.webp"),
  ]);
  await Promise.all(
    drawn.flatMap(({ name, png }) => [
      sharp(png).resize(480).avif({ quality: 58 }).toBuffer().then((b) => writeFile(`public/stage/${name}-480.avif`, b)),
      sharp(png).resize(960).avif({ quality: 55 }).toBuffer().then((b) => writeFile(`public/stage/${name}-960.avif`, b)),
      sharp(png).resize(640).webp({ quality: 80 }).toBuffer().then((b) => writeFile(`public/stage/${name}-640.webp`, b)),
    ]),
  );
}
