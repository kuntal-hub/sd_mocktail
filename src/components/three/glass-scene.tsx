"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/*
 * The hero glass (DESIGN-SYSTEM §5.3), made of code only: a tall glass with a gold rim, a drink that
 * goes from emerald to amber, ice and an orange wheel. No model or texture files. The drink leans with
 * the pointer, and the camera sinks towards it as the page scrolls. Loaded only by site/landing/hero-glass.tsx.
 */

const GOLD = "#D6B36A";
const TOP = 2.1; // rim
const FILL = 1.62; // surface of the drink
const radiusAt = (y: number) => 0.7 + 0.24 * Math.max(0, (y + 2) / 4.1) ** 1.6; // slightly wider towards the rim

const v = (x: number, y: number) => new THREE.Vector2(x, y);
const steps = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

function glassProfile(): THREE.Vector2[] {
  return [
    v(0, -2.18),
    v(0.62, -2.18),
    v(0.7, -2.12),
    ...steps(-2.02, TOP, 24).map((y) => v(radiusAt(y), y)),
    ...steps(TOP, -1.78, 24).map((y) => v(radiusAt(y) - 0.055, y)),
    v(0.5, -1.86),
    v(0, -1.88),
  ];
}

function drinkProfile(): THREE.Vector2[] {
  return [v(0, -1.84), v(0.5, -1.82), ...steps(-1.74, FILL, 28).map((y) => v(radiusAt(y) - 0.062, y)), ...steps(1, 0, 8).slice(1).map((k) => v((radiusAt(FILL) - 0.062) * k, FILL))];
}

/** Emerald at the bottom, through lime, to amber under the surface. */
function drinkGeometry(): THREE.LatheGeometry {
  const geometry = new THREE.LatheGeometry(drinkProfile(), 72);
  const stops: [number, THREE.Color][] = [
    [-1.9, new THREE.Color("#0f6b45")],
    [-0.6, new THREE.Color("#4f9a3f")],
    [0.5, new THREE.Color("#d3a92f")],
    [FILL, new THREE.Color("#f0a63a")],
  ];
  const position = geometry.getAttribute("position");
  const colours = new Float32Array(position.count * 3);
  const colour = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const next = Math.max(1, stops.findIndex(([at]) => y <= at));
    const [a, from] = stops[next - 1]!;
    const [b, to] = stops[next]!;
    colour.copy(from).lerp(to, THREE.MathUtils.clamp((y - a) / (b - a), 0, 1)).toArray(colours, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  return geometry;
}

/** The cut face of an orange, drawn once on a small canvas. */
function orangeFace(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  const disc = (r: number, fill: string) => {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    c.fill();
  };
  disc(128, "#e8831d");
  disc(116, "#fbe6bd");
  const parts = 9;
  for (let i = 0; i < parts; i++) {
    const a = (i / parts) * Math.PI * 2;
    const half = Math.PI / parts - 0.045;
    const flesh = c.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, 106);
    flesh.addColorStop(0, "#ffc766");
    flesh.addColorStop(1, "#f2952a");
    c.fillStyle = flesh;
    c.beginPath();
    c.moveTo(size / 2 + Math.cos(a) * 12, size / 2 + Math.sin(a) * 12);
    c.arc(size / 2, size / 2, 106, a - half, a + half);
    c.closePath();
    c.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft window light and a warm glow, baked into reflections once. */
function useRoomLight() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  React.useEffect(() => {
    const room = new THREE.Scene();
    const box = new THREE.BoxGeometry();
    const card = (colour: string, power: number, position: [number, number, number], scale: [number, number, number]) => {
      const mesh = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(power), side: THREE.DoubleSide }));
      mesh.position.set(...position);
      mesh.scale.set(...scale);
      room.add(mesh);
    };
    card("#123d32", 0.9, [0, 0, 0], [20, 20, 20]);
    card("#fff6e2", 9, [-6, 3, 3], [0.2, 7, 2.2]);
    card("#fff6e2", 5, [6, 2, 2], [0.2, 8, 1]);
    card("#ffd99a", 7, [0, 8, 0], [5, 0.2, 5]);
    card("#d6b36a", 3, [2, 0, -8], [6, 3, 0.2]);
    const pmrem = new THREE.PMREMGenerator(gl);
    const target = pmrem.fromScene(room, 0.03);
    // eslint-disable-next-line react-hooks/immutability -- the scene is a three.js object, not React state
    scene.environment = target.texture;
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
      box.dispose();
      room.traverse((o) => o instanceof THREE.Mesh && (o.material as THREE.Material).dispose());
    };
  }, [gl, scene]);
}

/** The surface of the drink leans by `lean` and carries a small ripple. */
function useDrinkMaterial() {
  return React.useMemo(() => {
    const uniforms = { lean: { value: new THREE.Vector2() }, time: { value: 0 } };
    const material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: "#6b4a10", emissiveIntensity: 0.25 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform vec2 lean;\nuniform float time;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float near = smoothstep(${(FILL - 0.5).toFixed(2)}, ${FILL.toFixed(2)}, position.y);
          transformed.y += near * (dot(lean, position.xz) + 0.008 * sin(position.x * 7.0 + time * 2.1) + 0.006 * sin(position.z * 9.0 - time * 1.7));`,
        );
    };
    return { material, uniforms };
  }, []);
}

const ICE: { at: [number, number, number]; turn: [number, number, number]; size: number }[] = [
  { at: [-0.3, 1.6, 0.26], turn: [0.3, 0.5, 0.2], size: 0.46 },
  { at: [0.32, 1.57, 0.3], turn: [-0.2, 0.9, 0.4], size: 0.42 },
  { at: [0.08, 1.62, -0.36], turn: [0.5, 0.2, -0.3], size: 0.44 },
];

function Drink({ scroll }: { scroll: React.RefObject<number> }) {
  useRoomLight();
  const group = React.useRef<THREE.Group>(null);
  const ice = React.useRef<THREE.Group>(null);
  const { material, uniforms } = useDrinkMaterial();
  const parts = React.useMemo(
    () => ({ glass: new THREE.LatheGeometry(glassProfile(), 96), drink: drinkGeometry(), cube: new RoundedBoxGeometry(1, 1, 1, 3, 0.14), orange: orangeFace() }),
    [],
  );
  React.useEffect(
    () => () => {
      for (const part of Object.values(parts)) part.dispose();
      material.dispose();
    },
    [parts, material],
  );
  const pointer = React.useRef({ x: 0, y: 0 });
  React.useEffect(() => {
    const move = (e: PointerEvent) => {
      pointer.current = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  const speed = React.useRef(new THREE.Vector2());

  /* eslint-disable react-hooks/immutability -- three.js objects are changed in place, frame by frame */
  useFrame(({ camera, clock }, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);
    const turn = pointer.current.x * 0.32;
    const tilt = pointer.current.y * 0.05;
    const before = g.rotation.y;
    g.rotation.y += (turn - g.rotation.y) * dt * 2.4;
    g.rotation.x += (tilt - g.rotation.x) * dt * 2.4;
    // The drink lags behind the glass like a weak spring, then settles.
    const lean = uniforms.lean.value;
    const push = (g.rotation.y - before) / Math.max(dt, 0.001);
    speed.current.x += (-lean.x * 38 - speed.current.x * 3.2 + push * 1.6) * dt;
    speed.current.y += (-lean.y * 38 - speed.current.y * 3.2 + tilt * 1.2) * dt;
    lean.addScaledVector(speed.current, dt).clampLength(0, 0.16);
    uniforms.time.value = clock.elapsedTime;
    if (ice.current) {
      ice.current.rotation.set(lean.y, 0, lean.x);
      ice.current.position.y = Math.sin(clock.elapsedTime * 1.1) * 0.012;
    }
    // Scrolling sinks the camera from above the rim into the drink.
    const p = THREE.MathUtils.smoothstep(scroll.current ?? 0, 0, 1);
    camera.position.set(0, 2.3 - p * 2.6, 11.4 - p * 4.4);
    camera.lookAt(0, 0.32 - p * 0.5, 0);
  });
  /* eslint-enable react-hooks/immutability */

  return (
    <group ref={group} rotation={[0, -0.12, 0]}>
      <mesh geometry={parts.drink} material={material} />
      <group ref={ice}>
        {ICE.map((cube) => (
          <mesh key={cube.size} geometry={parts.cube} position={cube.at} rotation={cube.turn} scale={cube.size}>
            <meshPhysicalMaterial color="#fff3d6" roughness={0.12} transparent opacity={0.62} clearcoat={1} />
          </mesh>
        ))}
      </group>
      {/* the thick foot of the glass, coloured by the drink above it */}
      <mesh position={[0, -1.99, 0]}>
        <cylinderGeometry args={[0.655, 0.6, 0.3, 96]} />
        <meshPhysicalMaterial color="#3f9163" roughness={0.18} clearcoat={1} emissive="#0f6b45" emissiveIntensity={0.35} />
      </mesh>
      <mesh geometry={parts.glass}>
        <meshPhysicalMaterial transmission={1} thickness={0.12} ior={1.45} roughness={0.03} clearcoat={1} envMapIntensity={1.3} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, TOP, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[radiusAt(TOP) - 0.028, 0.036, 16, 96]} />
        <meshStandardMaterial color={GOLD} metalness={1} roughness={0.22} />
      </mesh>
      <mesh position={[0, -2.02, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[radiusAt(-2.02) + 0.004, 0.014, 12, 96]} />
        <meshStandardMaterial color={GOLD} metalness={1} roughness={0.25} />
      </mesh>
      <mesh position={[-0.2, 0.84, -0.12]} rotation={[0.1, 0, 0.2]}>
        <cylinderGeometry args={[0.045, 0.045, 4.1, 24]} />
        <meshStandardMaterial color={GOLD} metalness={1} roughness={0.3} />
      </mesh>
      <mesh position={[0.86, 2.16, 0.22]} rotation={[Math.PI / 2, 0.12, -0.34]}>
        <cylinderGeometry args={[0.64, 0.64, 0.1, 64]} />
        <meshStandardMaterial attach="material-0" color="#e8831d" roughness={0.5} />
        <meshPhysicalMaterial attach="material-1" map={parts.orange} roughness={0.35} clearcoat={0.6} />
        <meshPhysicalMaterial attach="material-2" map={parts.orange} roughness={0.35} clearcoat={0.6} />
      </mesh>
    </group>
  );
}

export default function GlassScene({ scroll, running, onReady }: { scroll: React.RefObject<number>; running: boolean; onReady: () => void }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      frameloop={running ? "always" : "never"}
      camera={{ fov: 27, position: [0, 2.3, 11.4], near: 1, far: 40 }}
      gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
      onCreated={({ gl }) => {
        gl.transmissionResolutionScale = 0.6;
        // Show it after the first frames are really drawn.
        requestAnimationFrame(() => requestAnimationFrame(onReady));
      }}
      style={{ pointerEvents: "none" }}
    >
      <directionalLight position={[-3, 5, 4]} intensity={1.6} color="#fff2d8" />
      <Drink scroll={scroll} />
    </Canvas>
  );
}
