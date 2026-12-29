"use client";

import * as React from "react";
import { observeOnce } from "@/components/motion/in-view";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";

interface Navigator3d extends Navigator {
  connection?: { saveData?: boolean };
  deviceMemory?: number;
}

/** Names of renderers that draw with the processor: the page would stutter for the sake of a picture. */
const NO_CHIP = /swiftshader|llvmpipe|software|basic render/i;

let able: boolean | null = null;
/** Only devices that can draw it well: WebGL 2 on a real graphics chip, enough memory, no data saver. */
function canDraw3d(): boolean {
  if (able !== null) return able;
  const nav = navigator as Navigator3d;
  able = false;
  if (nav.connection?.saveData || (nav.deviceMemory ?? 8) < 3) return able;
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return able;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  able = !NO_CHIP.test(renderer);
  return able;
}

const never = () => () => {};

/**
 * How a scene of the landing page is shown: "wait" in the server HTML, then "3d" or "still". Reduced
 * motion, data saver, a weak device, a lost graphics chip and a failed download all end in "still",
 * where drawn pictures of the same objects stand in the normal page (ANIM-05, MOT-09).
 */
export function useStage() {
  const reduced = useReducedMotion();
  const capable = React.useSyncExternalStore<boolean | null>(never, canDraw3d, () => null);
  const [broken, setBroken] = React.useState(false);
  const mode: "wait" | "still" | "3d" = capable === null ? "wait" : reduced || !capable || broken ? "still" : "3d";
  const fail = React.useCallback(() => setBroken(true), []);
  return { mode, fail };
}

/**
 * Runs `start` once the element comes near the screen, in 3D mode only. `start` gets a signal that
 * ends when the visitor leaves the page, and returns what to undo then.
 */
export function useScene(
  ref: React.RefObject<HTMLElement | null>,
  mode: "wait" | "still" | "3d",
  fail: () => void,
  start: (signal: AbortSignal) => Promise<(() => void) | void>,
  margin = "1000px 0px",
) {
  const latest = React.useRef(start);
  React.useEffect(() => {
    latest.current = start;
  });
  React.useEffect(() => {
    const el = ref.current;
    if (!el || mode !== "3d") return;
    const end = new AbortController();
    let undo: (() => void) | void;
    const stop = observeOnce(
      el,
      () => {
        latest.current(end.signal).then(
          (u) => {
            undo = u;
            if (end.signal.aborted) u?.();
          },
          (error: unknown) => {
            if (end.signal.aborted) return;
            console.warn("The 3D scene could not start:", error);
            fail();
          },
        );
      },
      margin,
    );
    return () => {
      stop();
      end.abort();
      undo?.();
    };
  }, [ref, mode, fail, margin]);
}
