"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { PlateDish } from "@/modules/enquiries/plate";
import { useScene, useStage } from "./use-stage";

/** What the page may ask of the 3D thali. */
export interface ThaliControls {
  serve: (dishes: readonly PlateDish[], quick?: boolean) => void;
  turn: (dx: number) => void;
}

/** The thali in 3D where the device suits it; the drawing in `children` everywhere else (LP-04). */
export function ThaliView({ chosen, dishes, children }: { chosen: PlateDish[]; dishes: PlateDish[]; children: React.ReactNode }) {
  const host = React.useRef<HTMLDivElement>(null);
  const stage = React.useRef<ThaliControls | null>(null);
  const now = React.useRef(chosen);
  const [ready, setReady] = React.useState(false);
  const { mode, fail } = useStage();
  React.useEffect(() => {
    now.current = chosen;
    stage.current?.serve(chosen);
  }, [chosen]);
  useScene(host, mode, fail, async (signal) => {
    const [{ thaliStage }, { observeOnce }] = await Promise.all([import("@/components/three/stage/small-stages"), import("@/components/motion/in-view")]);
    const el = host.current!;
    const thali = await thaliStage(el, dishes, { onLost: fail, signal });
    if (!thali || signal.aborted) return;
    setReady(true);
    // The first dishes land when the visitor sees the plate.
    const stop = observeOnce(
      el,
      () => {
        stage.current = thali;
        thali.serve(now.current);
      },
      "0px 0px -35% 0px",
    );
    let x: number | null = null;
    const down = (e: PointerEvent) => {
      x = e.clientX;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (x === null) return;
      thali.turn(e.clientX - x);
      x = e.clientX;
    };
    const up = () => (x = null);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      stop();
      stage.current = null;
      setReady(false);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  });
  const is3d = mode === "3d";
  return (
    <div
      data-stage={mode}
      className="relative lg:mx-auto lg:w-full max-lg:sticky max-lg:top-16 max-lg:z-10 max-lg:-mx-4 max-lg:h-60 max-lg:bg-ivory max-lg:px-4 max-lg:after:absolute max-lg:after:inset-x-0 max-lg:after:top-full max-lg:after:h-5 max-lg:after:bg-linear-to-b max-lg:after:from-ivory max-lg:after:to-transparent sm:max-lg:-mx-6 md:max-lg:h-80 low:relative low:top-0 low:h-56"
    >
      <div className={cn("transition-opacity duration-300 max-lg:h-full", is3d && ready && "opacity-0")}>{children}</div>
      <div ref={host} aria-hidden="true" className={cn("absolute -inset-x-4 -top-28 -bottom-6 touch-pan-y max-lg:inset-x-0 transition-opacity duration-500 lg:-inset-x-10", is3d ? "cursor-grab active:cursor-grabbing" : "hidden", !ready && "opacity-0")} />
    </div>
  );
}
