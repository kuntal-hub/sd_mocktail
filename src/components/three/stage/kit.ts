import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/*
 * What every 3D object of the landing page is made of: one set of materials, a few shapes and a
 * builder that joins still parts into as few draw calls as possible. No model or texture files.
 */

export type V3 = readonly [number, number, number];

/** One object of the page. Its feet stand on y = 0 and it is about two units tall. */
export interface Model {
  group: THREE.Group;
  /** `on` goes from 0 (resting) to 1 (this is the one being looked at). */
  tick?: (time: number, on: number) => void;
}

export const COLOURS = {
  forest: "#123D32",
  gold: "#E9BE68",
  ivory: "#F6EEDC",
  marigold: "#EE8A17",
  saffron: "#F6BE2C",
  alta: "#B3202C",
  rose: "#DB5C80",
  leaf: "#34692F",
} as const;

export function makeMaterials() {
  const { MeshStandardMaterial: Std, MeshPhysicalMaterial: Phys, MeshBasicMaterial: Basic } = THREE;
  const m = {
    gold: new Std({ color: COLOURS.gold, metalness: 1, roughness: 0.24 }),
    brass: new Std({ color: "#DDA954", metalness: 1, roughness: 0.38 }),
    silver: new Std({ color: "#E9ECEC", metalness: 1, roughness: 0.16 }),
    mirror: new Std({ color: "#FFFFFF", metalness: 1, roughness: 0.03 }),
    ivory: new Phys({ color: COLOURS.ivory, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 }),
    cloth: new Std({ color: "#F3E9D6", roughness: 0.92, side: THREE.DoubleSide }),
    forest: new Phys({ color: "#1B5B46", roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.2, side: THREE.DoubleSide }),
    alta: new Phys({ color: COLOURS.alta, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.3, side: THREE.DoubleSide }),
    velvet: new Phys({ color: "#8E1626", roughness: 0.8, sheen: 1, sheenColor: new THREE.Color("#FF8C8C"), sheenRoughness: 0.4 }),
    marigold: new Phys({ color: COLOURS.marigold, roughness: 0.45, clearcoat: 0.6 }),
    saffron: new Phys({ color: COLOURS.saffron, roughness: 0.45, clearcoat: 0.6 }),
    rose: new Phys({ color: COLOURS.rose, roughness: 0.45, clearcoat: 0.6 }),
    leaf: new Std({ color: COLOURS.leaf, roughness: 0.6, side: THREE.DoubleSide }),
    black: new Phys({ color: "#20272A", roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    rubber: new Std({ color: "#262D30", roughness: 0.7 }),
    wood: new Std({ color: "#7A4A25", roughness: 0.55 }),
    pane: new Phys({ color: "#16323A", roughness: 0.06, clearcoat: 1, metalness: 0.2 }),
    gem: new Phys({ color: "#F4FBFF", emissive: "#9FD0E6", emissiveIntensity: 0.22, roughness: 0.02, metalness: 0.7, clearcoat: 1, flatShading: true, envMapIntensity: 2.2 }),
    paper: new Std({ color: "#FFFDF6", roughness: 0.85, side: THREE.DoubleSide }),
    bulb: new Basic({ color: new THREE.Color("#FFE2A6").multiplyScalar(1.35) }),
    flame: new Basic({ color: new THREE.Color("#FFB74A").multiplyScalar(1.4) }),
    bloom: new Std({ color: "#FFFFFF", roughness: 0.7, vertexColors: true, side: THREE.DoubleSide }),
  };
  return m;
}
export type Materials = ReturnType<typeof makeMaterials>;
type MaterialName = keyof Materials;

/* Shapes */

/** A shape turned on a wheel, from [radius, height] pairs. */
export const lathe = (points: readonly (readonly [number, number])[], segments = 40) =>
  new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), segments);
/** The same, with the corners between the points rounded off. */
export const turned = (points: readonly (readonly [number, number])[], segments = 56) => {
  const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.LatheGeometry(curve.getPoints(points.length * 6).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), segments);
};
export const box = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const rod = (r: number, h: number, r2 = r, segments = 20) => new THREE.CylinderGeometry(r2, r, h, segments);
export const ball = (r: number, detail = 24) => new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7));
export const hoop = (r: number, tube: number, arc = Math.PI * 2, segments = 56) => new THREE.TorusGeometry(r, tube, 10, segments, arc);
export const disc = (r: number, h: number, segments = 48) => new THREE.CylinderGeometry(r, r, h, segments);
export const tube = (points: readonly V3[], r: number, segments = 28) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, r, 7);

/** A flat outline given thickness and soft edges; centred on z. */
export function slab(outline: readonly (readonly [number, number])[], depth: number, bevel = 0.05, smooth = true): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const pts = outline.map(([x, y]) => new THREE.Vector2(x, y));
  shape.moveTo(pts[0]!.x, pts[0]!.y);
  if (smooth) shape.splineThru(pts.slice(1));
  else for (const p of pts.slice(1)) shape.lineTo(p.x, p.y);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** An arch (a doorway with a round top) as an outline, standing on y = 0. */
export function archOutline(width: number, height: number, steps = 24): [number, number][] {
  const r = width / 2;
  const top = Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * Math.PI;
    return [Math.cos(a) * r, height - r + Math.sin(a) * r] as [number, number];
  });
  return [[r, 0], ...top, [-r, 0]];
}

/** Points on a hanging line between two points. */
export function hang(a: V3, b: V3, sag: number, count: number): V3[] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const k = i / count;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k] as V3;
  });
}

/** The same "random" numbers every time, so pictures of the scene can be repeated. */
export function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** A marigold: small cupped petals standing on all sides of a darker heart, the same from everywhere. */
function bloomGeometry(petals: number, rows: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, shade: (i: number) => number) => {
    const n = g.getAttribute("position").count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.fill(shade(i), i * 3, i * 3 + 3);
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.deleteAttribute("uv");
    parts.push(g);
  };
  paint(new THREE.IcosahedronGeometry(0.72, 1), () => 0.5);
  const out = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < petals; i++) {
    const y = 1 - ((i + 0.5) / petals) * 2;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - y * y);
    out.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const wide = Math.sqrt(26 / petals) * 0.78;
    const petal = new THREE.PlaneGeometry(1, 1, 2, rows);
    const p = petal.getAttribute("position");
    const tall = Array.from({ length: p.count }, (_, j) => p.getY(j) + 0.5);
    for (let j = 0; j < p.count; j++) {
      const k = tall[j]!;
      const x = p.getX(j) * wide * (0.55 + 0.6 * Math.sin(Math.min(1, k * 0.9 + 0.12) * Math.PI));
      // From the heart outwards, then curling over at the tip
      p.setXYZ(j, x, (k - 0.35) * 0.78, 0.62 + k * 0.42 - k * k * 0.16 + x * x * 0.5);
    }
    const g = petal.toNonIndexed();
    petal.dispose();
    g.computeVertexNormals();
    const height = Array.from({ length: g.getAttribute("position").count }, (_, j) => g.getAttribute("position").getY(j) / 0.78 + 0.35);
    q.setFromUnitVectors(up, out).multiply(new THREE.Quaternion().setFromAxisAngle(up, i * 1.7));
    g.applyQuaternion(q);
    paint(g, (j) => 0.52 + 0.52 * height[j]!);
  }
  const joined = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return joined;
}
/** A soft round glow, used around lamps and flames. */
function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,.55)");
  g.addColorStop(0.5, "rgba(255,255,255,.12)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export interface Flower {
  at: V3;
  size: number;
  colour?: string;
}

/** Materials, shared shapes and textures of one scene. Everything is given back in `dispose`. */
export class Kit {
  readonly mat = makeMaterials();
  readonly petal = bloomGeometry(26, 2);
  readonly bud = bloomGeometry(12, 1);
  readonly glowMap = glowTexture();
  private readonly extra: { dispose(): void }[] = [];

  own<T extends { dispose(): void }>(thing: T): T {
    this.extra.push(thing);
    return thing;
  }

  build(): Part {
    return new Part(this);
  }

  /** A light that shines without lighting: cheap, and it looks right at night. */
  glow(size: number, colour = "#FFC66B", opacity = 0.7): THREE.Sprite {
    const material = this.own(new THREE.SpriteMaterial({ map: this.glowMap, color: colour, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const s = new THREE.Sprite(material);
    s.scale.setScalar(size);
    s.raycast = () => {};
    return s;
  }

  flowers(list: readonly Flower[], palette: readonly string[] = [COLOURS.marigold, COLOURS.saffron, "#F29F1F"]): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(list.length > 200 ? this.bud : this.petal, this.mat.bloom, list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    const roll = dice(list.length * 31 + 7);
    list.forEach((f, i) => {
      q.setFromEuler(e.set(roll() * 6, roll() * 6, roll() * 6));
      m.compose(new THREE.Vector3(...f.at), q, new THREE.Vector3().setScalar(f.size * (0.9 + roll() * 0.25)));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(f.colour ?? palette[Math.floor(roll() * palette.length)]!));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  dispose(): void {
    for (const m of Object.values(this.mat)) m.dispose();
    for (const x of this.extra) x.dispose();
    this.petal.dispose();
    this.bud.dispose();
    this.glowMap.dispose();
  }
}

/**
 * Collects still parts by material and joins them at the end. Parts that move are `sub` parts with
 * a group of their own.
 */
export class Part {
  readonly group = new THREE.Group();
  private readonly buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private readonly subs: Part[] = [];
  constructor(private readonly kit: Kit) {}

  add(material: MaterialName | THREE.Material, geometry: THREE.BufferGeometry, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: V3 | number = 1): this {
    const mat = typeof material === "string" ? this.kit.mat[material] : material;
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    const s = typeof scale === "number" ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), s));
    const bucket = this.buckets.get(mat);
    if (bucket) bucket.push(g);
    else this.buckets.set(mat, [g]);
    return this;
  }

  /** The same thing several times around the middle. */
  around(count: number, place: (angle: number, i: number) => void): this {
    for (let i = 0; i < count; i++) place((i / count) * Math.PI * 2, i);
    return this;
  }

  /** A part that moves on its own. */
  sub(at: V3 = [0, 0, 0]): Part {
    const part = new Part(this.kit);
    part.group.position.set(...at);
    this.group.add(part.group);
    this.subs.push(part);
    return part;
  }

  put(...objects: THREE.Object3D[]): this {
    this.group.add(...objects);
    return this;
  }

  flowers(list: readonly Flower[], palette?: readonly string[]): this {
    return this.put(this.kit.flowers(list, palette));
  }

  done(): THREE.Group {
    for (const sub of this.subs) sub.done();
    for (const [material, list] of this.buckets) {
      const geometry = this.kit.own(mergeGeometries(list));
      for (const g of list) g.dispose();
      const mesh = new THREE.Mesh(geometry, material);
      const shines = material instanceof THREE.MeshBasicMaterial;
      mesh.castShadow = !shines;
      mesh.receiveShadow = !shines;
      this.group.add(mesh);
    }
    this.buckets.clear();
    return this.group;
  }
}

/** Reflections of a room with a few warm lamps, made once per scene. */
export function roomLight(renderer: THREE.WebGLRenderer, scene: THREE.Scene, strength = 1): () => void {
  const room = new THREE.Scene();
  const cube = new THREE.BoxGeometry();
  const card = (colour: string, power: number, at: V3, size: V3) => {
    const mesh = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(...at);
    mesh.scale.set(...size);
    room.add(mesh);
  };
  card("#2C5447", 0.9, [0, 0, 0], [20, 20, 20]);
  card("#FFF3DC", 10, [-6, 4, 4], [0.2, 6, 3]);
  card("#FFE3B4", 6, [7, 3, 2], [0.2, 7, 2]);
  card("#FFE9C8", 8, [0, 8, 1], [6, 0.2, 4]);
  card("#D6B36A", 3, [2, 1, -8], [7, 2, 0.2]);
  card("#FFF1D6", 3.2, [1, 1.5, 9], [5, 4, 0.2]);
  card("#FFB27A", 2, [-3, -3, 8], [5, 1, 0.2]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.04);
  scene.environment = target.texture;
  scene.environmentIntensity = strength;
  return () => {
    scene.environment = null;
    target.dispose();
    pmrem.dispose();
    cube.dispose();
    room.traverse((o) => o instanceof THREE.Mesh && (o.material as THREE.Material).dispose());
  };
}

export const mix = THREE.MathUtils.lerp;
export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
export const smooth = (n: number) => THREE.MathUtils.smoothstep(n, 0, 1);
