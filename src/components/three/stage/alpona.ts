import * as THREE from "three";

const TAU = Math.PI * 2;
/** Radius of the painted floor in the measure of the drawing below. */
export const EDGE = 8.5;

/** Alpona, the white floor painting of Bengal, on the red floor of the stage. Original geometry. */
export function alpona(size: number): THREE.CanvasTexture {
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
