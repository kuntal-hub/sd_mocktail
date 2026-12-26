"use client";

import * as React from "react";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";
import { cn } from "@/lib/utils";

const GlassScene = React.lazy(() => import("@/components/three/glass-scene"));

interface Navigator3d extends Navigator {
  connection?: { saveData?: boolean };
  deviceMemory?: number;
}

/** Names of renderers that draw with the processor: the page would stutter for the sake of an ornament. */
const NO_CHIP = /swiftshader|llvmpipe|software|basic render/i;

/** Only devices that can draw it well: WebGL 2 on a real graphics chip, enough memory, no data saver. */
function canDraw3d(): boolean {
  const nav = navigator as Navigator3d;
  if (nav.connection?.saveData || (nav.deviceMemory ?? 8) < 4) return false;
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return !NO_CHIP.test(renderer);
}

/** A lost graphics chip or a failed download leaves the still picture in place. */
class KeepStill extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The still picture (`children`, in the server HTML) and, on devices that suit it, the 3D glass over
 * it. The glass answers to scrolling and to the pointer, so its code is fetched only when the visitor
 * first moves, touches or scrolls: reading the page never waits for it. Never for reduced motion, and
 * it stops drawing off screen and in a hidden tab (ANIM-05, MOT-09).
 */
export function HeroGlass({ children, className }: { children: React.ReactNode; className?: string }) {
  const box = React.useRef<HTMLDivElement>(null);
  const scroll = React.useRef(0);
  const reduced = useReducedMotion();
  const [wanted, setWanted] = React.useState(false);
  const [ready, setReady] = React.useState(false);
  const [running, setRunning] = React.useState(true);

  React.useEffect(() => {
    if (reduced) return;
    let ended = false;
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1200));
    const signs = ["pointermove", "pointerdown", "touchstart", "scroll", "keydown"] as const;
    const stop = () => signs.forEach((s) => window.removeEventListener(s, start));
    const start = () => {
      stop();
      idle(() => !ended && canDraw3d() && setWanted(true));
    };
    for (const s of signs) window.addEventListener(s, start, { passive: true });
    return () => {
      ended = true;
      stop();
    };
  }, [reduced]);

  React.useEffect(() => {
    const el = box.current;
    if (!el || !wanted) return;
    let onScreen = true;
    const update = () => setRunning(onScreen && !document.hidden);
    const watch = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      update();
    });
    const onScroll = () => {
      scroll.current = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.9)));
    };
    watch.observe(el);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      watch.disconnect();
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("scroll", onScroll);
    };
  }, [wanted]);

  const show3d = wanted && !reduced;
  return (
    <div ref={box} className={cn("relative", className)} data-hero-glass={show3d && ready ? "3d" : "still"}>
      <div className={cn("size-full transition-opacity duration-500", show3d && ready && "opacity-0")}>{children}</div>
      {show3d ? (
        <KeepStill>
          <React.Suspense fallback={null}>
            <div className={cn("absolute inset-0 transition-opacity duration-500", !ready && "opacity-0")} aria-hidden="true">
              <GlassScene scroll={scroll} running={running} onReady={() => setReady(true)} />
            </div>
          </React.Suspense>
        </KeepStill>
      ) : null}
    </div>
  );
}
