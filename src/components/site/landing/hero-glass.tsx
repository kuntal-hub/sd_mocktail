"use client";

import * as React from "react";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";
import { cn } from "@/lib/utils";

const GlassScene = React.lazy(() => import("@/components/three/glass-scene"));

interface Navigator3d extends Navigator {
  connection?: { saveData?: boolean };
  deviceMemory?: number;
}

/** Only devices that can draw it well: WebGL 2 on a real graphics chip, enough memory, no data saver. */
function canDraw3d(): boolean {
  const nav = navigator as Navigator3d;
  if (nav.connection?.saveData || (nav.deviceMemory ?? 8) < 4) return false;
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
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
 * it. The 3D code is fetched after the page has loaded and the browser is idle, never for reduced
 * motion, and it stops drawing off screen and in a hidden tab (ANIM-05, MOT-09).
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
    const plan = () => idle(() => !ended && canDraw3d() && setWanted(true));
    if (document.readyState === "complete") plan();
    else window.addEventListener("load", plan, { once: true });
    return () => {
      ended = true;
      window.removeEventListener("load", plan);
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
