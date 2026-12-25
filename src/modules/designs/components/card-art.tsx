import { circle, dotRing, petal, petalRing, polar } from "@/components/brand/alpona/geometry";

/**
 * Drawings for the cards, computed from simple rules like the alpona set (DESIGN-SYSTEM §4.2), so
 * nothing is copied from existing artwork. All are decoration.
 */

const stroke = (color: string, width: number) =>
  ({ fill: "none", stroke: color, strokeWidth: width, strokeLinecap: "round", strokeLinejoin: "round" }) as const;

/** A marigold seen from the front: two rings of petals and a heart. */
export function Marigold({ x, y, r, color, heart }: { x: number; y: number; r: number; color: string; heart: string }) {
  return (
    <g>
      <path d={petalRing(x, y, 12, r * 0.25, r, 0, 0.62)} fill={color} />
      <path d={petalRing(x, y, 9, r * 0.12, r * 0.62, 0.5, 0.6)} fill={heart} opacity={0.55} />
      <circle cx={x} cy={y} r={r * 0.2} fill={heart} />
    </g>
  );
}

/** Marigolds threaded on a string that hangs straight down, with a mango-leaf tassel at its end. */
export function Strand({ x, length, r, color, heart, leaf }: { x: number; length: number; r: number; color: string; heart: string; leaf: string }) {
  const step = r * 1.55;
  const count = Math.max(1, Math.floor((length - r) / step));
  const end = r + count * step;
  return (
    <g>
      <path d={`M${x} 0V${end}`} {...stroke(leaf, 3)} />
      {Array.from({ length: count }, (_, i) => (
        <Marigold key={i} x={x} y={r * 0.7 + i * step} r={r} color={i % 4 === 3 ? heart : color} heart={i % 4 === 3 ? color : heart} />
      ))}
      <path d={[-0.42, 0, 0.42].map((a) => petal(x, end - r * 0.4, Math.PI / 2 + a, 2, r * 2.6, 0.26)).join("")} fill={leaf} />
    </g>
  );
}

/** A garland hanging in a curve between two points. */
export function Swag({ from, to, y, drop, r, color, heart }: { from: number; to: number; y: number; drop: number; r: number; color: string; heart: string }) {
  const count = Math.round(((to - from) * 1.12 + drop * 0.6) / (r * 1.5));
  return (
    <g>
      {Array.from({ length: count + 1 }, (_, i) => {
        const t = i / count;
        return <Marigold key={i} x={from + (to - from) * t} y={y + drop * 4 * t * (1 - t)} r={r} color={i % 3 === 1 ? heart : color} heart={i % 3 === 1 ? color : heart} />;
      })}
    </g>
  );
}

/** Flowers in a ring, for the exchange of garlands. */
export function Wreath({ cx, cy, radius, r, count, color, heart, leaf }: { cx: number; cy: number; radius: number; r: number; count: number; color: string; heart: string; leaf: string }) {
  const at = (i: number) => polar(cx, cy, radius, -Math.PI / 2 + (i * Math.PI * 2) / count);
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const angle = -Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / count;
        return (
          <g key={`leaf-${i}`} fill={leaf}>
            <path d={petal(cx, cy, angle + 0.05, radius + r * 0.2, radius + r * 1.6, 0.34)} />
            <path d={petal(cx, cy, angle - 0.05, radius - r * 1.4, radius - r * 0.2, 0.3)} />
          </g>
        );
      })}
      {Array.from({ length: count }, (_, i) => {
        const p = at(i);
        return <Marigold key={i} x={p.x} y={p.y} r={r} color={i % 3 === 0 ? heart : color} heart={i % 3 === 0 ? color : heart} />;
      })}
    </g>
  );
}

/** Butterfly of Prajapati, the sign on Bengali wedding cards. Centred on `cx, cy`; about 2 × `s` wide. */
export function Butterfly({ cx, cy, s, color, inner }: { cx: number; cy: number; s: number; color: string; inner: string }) {
  const upper = "M0 -6C14 -62 52 -98 92 -92C112 -88 108 -52 92 -30C74 -6 34 6 2 6Z";
  const lower = "M2 6C34 8 66 18 72 44C76 66 54 80 38 70C18 58 6 32 2 6Z";
  const wing = (
    <>
      <path d={upper} fill={color} />
      <path d={lower} fill={color} />
      <path d="M14 -16C26 -52 54 -76 84 -76C94 -72 90 -50 80 -36C64 -16 38 -6 14 -6Z" {...stroke(inner, 2)} />
      <path d={petalRing(66, -52, 8, 4, 16, 0, 0.4)} fill={inner} />
      <path d={petal(18, -10, -0.72, 6, 34, 0.24)} fill={inner} />
      <path d="M12 14C30 18 52 26 58 44C60 58 48 64 40 58C26 48 16 30 12 14Z" {...stroke(inner, 2)} />
      <path d={petalRing(42, 42, 6, 2, 10, 0, 0.42)} fill={inner} />
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} cx={96 - i * 3} cy={-80 + i * 11} r={2} fill={inner} />
      ))}
    </>
  );
  return (
    <g transform={`translate(${cx} ${cy}) scale(${s / 100})`}>
      <g>{wing}</g>
      <g transform="scale(-1 1)">{wing}</g>
      <path d="M0 -34C6 -24 7 18 0 44C-7 18 -6 -24 0 -34Z" fill={color} stroke={inner} strokeWidth={2} />
      <path d="M-2 -34C-6 -58 -16 -74 -30 -84M2 -34C6 -58 16 -74 30 -84" {...stroke(color, 3)} />
      <circle cx={-31} cy={-86} r={4} fill={color} />
      <circle cx={31} cy={-86} r={4} fill={color} />
    </g>
  );
}

/** A string of small lights between two points. */
export function Lights({ from, to, y1, y2, drop, count, color, wire }: { from: number; to: number; y1: number; y2: number; drop: number; count: number; color: string; wire: string }) {
  const mid = (from + to) / 2;
  const low = (y1 + y2) / 2 + drop * 2;
  const at = (t: number) => ({
    x: (1 - t) ** 2 * from + 2 * t * (1 - t) * mid + t * t * to,
    y: (1 - t) ** 2 * y1 + 2 * t * (1 - t) * low + t * t * y2,
  });
  return (
    <g>
      <path d={`M${from} ${y1}Q${mid} ${low} ${to} ${y2}`} {...stroke(wire, 2.5)} />
      {Array.from({ length: count }, (_, i) => {
        const p = at((i + 0.5) / count);
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y + 14} r={24} fill={color} opacity={0.14} />
            <path d={`M${p.x} ${p.y}v6`} {...stroke(wire, 3)} />
            <path d={`M${p.x - 6} ${p.y + 6}h12q5 16 -6 22q-11 -6 -6 -22Z`} fill={color} />
          </g>
        );
      })}
    </g>
  );
}

/** A Bengali fighter kite: a square on its corner with a bow, a spine and a small tail. */
export function Kite({ cx, cy, s, turn, body, half, line }: { cx: number; cy: number; s: number; turn: number; body: string; half: string; line: string }) {
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${turn}) scale(${s / 100})`}>
      <path d="M0 -100L100 0L0 100L-100 0Z" fill={body} />
      <path d="M0 -100L100 0L0 100Z" fill={half} />
      <path d="M-22 122L0 96L22 122Z" fill={half} />
      <path d="M0 -100V100M-100 0Q0 -74 100 0" {...stroke(line, 3)} />
    </g>
  );
}

/** The rim of a brass plate: petals between two rings. */
export function PlateRim({ cx, cy, r, color, count = 48 }: { cx: number; cy: number; r: number; color: string; count?: number }) {
  return (
    <g>
      <path d={circle(cx, cy, r)} {...stroke(color, 5)} />
      <path d={petalRing(cx, cy, count, r - 44, r - 12, 0, 0.7)} {...stroke(color, 2)} />
      <path d={dotRing(cx, cy, count, r - 54)} {...stroke(color, 6)} />
      <path d={circle(cx, cy, r - 66)} {...stroke(color, 2)} />
    </g>
  );
}

/** Woven flower of a Jamdani sari: a stepped diamond with four leaves, on the threads of the cloth. */
export function Buti({ x, y, s, color, inner }: { x: number; y: number; s: number; color: string; inner: string }) {
  const u = s / 9;
  // Row by row, as the weaver places the thread: half-widths of a stepped diamond.
  const rows = [0, 1, 2, 3, 4, 3, 2, 1, 0];
  return (
    <g>
      {rows.map((w, i) => (
        <rect key={i} x={x - (w + 0.5) * u} y={y + (i - 4.5) * u} width={(w * 2 + 1) * u} height={u + 0.4} fill={color} />
      ))}
      {[0, 1, 0].map((w, i) => (
        <rect key={`i${i}`} x={x - (w + 0.5) * u} y={y + (i - 1.5) * u} width={(w * 2 + 1) * u} height={u + 0.4} fill={inner} />
      ))}
    </g>
  );
}

/** Balloon with a highlight and a knot. */
export function Balloon({ cx, cy, r, color, shine, string }: { cx: number; cy: number; r: number; color: string; shine: string; string?: string }) {
  return (
    <g>
      {string ? <path d={string} {...stroke(color, 2.5)} /> : null}
      <path d={`M${cx} ${cy + r * 1.1}l${r * 0.09} ${r * 0.12}h${-r * 0.18}Z`} fill={color} />
      <ellipse cx={cx} cy={cy} rx={r} ry={r * 1.12} fill={color} />
      <path d={`M${cx - r * 0.74} ${cy - r * 0.44}Q${cx - r * 0.6} ${cy - r * 0.8} ${cx - r * 0.26} ${cy - r * 0.92}`} {...stroke(shine, r * 0.07)} opacity={0.55} />
    </g>
  );
}
