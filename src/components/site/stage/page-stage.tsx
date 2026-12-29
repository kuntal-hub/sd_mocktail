"use client";

import * as React from "react";
import { StageStill } from "@/components/site/landing/stage-still";
import { useScene, useStage } from "@/components/site/landing/use-stage";
import { useRouter } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import type { CastName, TopStage } from "./cast";

/** Turning by hand, a tap on an object, and the object under the pointer. Returns what undoes it. */
function handle(el: HTMLElement, stage: TopStage, pick: (i: number) => void): () => void {
  let from: { x: number; y: number; at: number } | null = null;
  let last = { x: 0, t: 0, speed: 0 };
  let moved = false;
  const spot = (e: PointerEvent): [number, number] => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    from = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    last = { x: e.clientX, t: e.timeStamp, speed: 0 };
    moved = false;
  };
  const move = (e: PointerEvent) => {
    if (!from) {
      if (e.pointerType === "touch") return;
      const i = stage.at(...spot(e));
      stage.hover(i);
      el.style.cursor = i < 0 ? "grab" : "pointer";
      return;
    }
    if (!moved && Math.abs(e.clientX - from.x) > 6) {
      moved = true;
      el.setPointerCapture(e.pointerId);
    }
    if (!moved) return;
    const dx = e.clientX - last.x;
    last = { x: e.clientX, t: e.timeStamp, speed: (dx / Math.max(8, e.timeStamp - last.t)) * 1000 };
    stage.drag(dx);
    el.style.cursor = "grabbing";
  };
  const up = (e: PointerEvent) => {
    if (!from) return;
    from = null;
    if (moved) stage.release(e.timeStamp - last.t < 80 ? last.speed : 0);
    else if (e.type === "pointerup") {
      const i = stage.at(...spot(e));
      if (i >= 0) pick(i);
    }
  };
  const leave = () => stage.hover(-1);
  const all = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, pointerleave: leave } as const;
  for (const [name, f] of Object.entries(all)) el.addEventListener(name, f as EventListener);
  return () => {
    for (const [name, f] of Object.entries(all)) el.removeEventListener(name, f as EventListener);
  };
}

const HOST = "absolute inset-0 touch-pan-y cursor-grab transition-opacity duration-500";

/**
 * Up to three objects on a round plinth beside the title of a page: 3D where the device suits it, a
 * drawn picture of the first one elsewhere. An ornament: everything it shows is also in words.
 */
export function PageStage({ cast, palettes = [], className }: { cast: readonly CastName[]; palettes?: readonly (readonly string[])[]; className?: string }) {
  const host = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = React.useState(false);
  const { mode, fail } = useStage();
  useScene(host, mode, fail, async (signal) => {
    const { castStage } = await import("@/components/three/stage/page-stage");
    const el = host.current;
    if (!el || signal.aborted) return;
    const stage = await castStage(el, cast, palettes, { onLost: fail, signal });
    if (!stage || signal.aborted) return;
    setReady(true);
    return handle(el, stage, stage.poke);
  });
  return (
    <div data-page-stage={mode} data-ready={ready || undefined} className={cn("relative h-72 sm:h-80 lg:h-104 low:h-60", className)} aria-hidden="true">
      {mode === "still" ? <StageStill name={cast[0] ?? "custom"} eager sizes="(min-width: 1024px) 26rem, 20rem" className="absolute inset-0 size-full" /> : null}
      <div ref={host} className={cn(HOST, "-inset-x-4 sm:-inset-x-6 lg:-inset-x-10", mode === "still" && "hidden", !ready && "opacity-0")} />
    </div>
  );
}

/**
 * All services on a runner that passes by: drag it, or tap an object to open its page. The same
 * services stand as links in the page below, so nothing here is needed to find one.
 */
export function ServiceParade({ items }: { items: readonly { slug: string; name: string; art: CastName }[] }) {
  const host = React.useRef<HTMLDivElement>(null);
  const names = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = React.useState(false);
  const { mode, fail } = useStage();
  const router = useRouter();
  useScene(host, mode, fail, async (signal) => {
    const { paradeStage } = await import("@/components/three/stage/page-stage");
    const el = host.current;
    if (!el || signal.aborted) return;
    const labels = Array.from(names.current?.children ?? []) as HTMLElement[];
    const place = (i: number, x: number, y: number, near: number) => {
      const label = labels[i];
      if (!label) return;
      label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
      label.style.opacity = near > 0 ? String(Math.min(1, near * 4)) : "0";
    };
    const stage = await paradeStage(
      el,
      items.map((s) => s.art),
      place,
      { onLost: fail, signal },
    );
    if (!stage || signal.aborted) return;
    setReady(true);
    return handle(el, stage, (i) => {
      stage.poke(i);
      const slug = items[i]?.slug;
      if (slug) window.setTimeout(() => router.push(`/services/${slug}`), 320);
    });
  });
  return (
    <div data-page-stage={mode} data-ready={ready || undefined} className="relative h-80 overflow-clip lg:h-104 low:h-64" aria-hidden="true">
      {mode === "still" ? (
        <div className="flex h-full items-center justify-center gap-6">
          {items.slice(0, 6).map((s) => (
            <StageStill key={s.slug} name={s.art} eager sizes="16rem" className="size-44 shrink-0 lg:size-60" />
          ))}
        </div>
      ) : (
        <>
          <div ref={host} className={cn(HOST, !ready && "opacity-0")} />
          <div ref={names} className={cn("pointer-events-none absolute inset-0 transition-opacity duration-500", !ready && "opacity-0")}>
            {items.map((s) => (
              <span key={s.slug} className="absolute top-0 left-0 w-44 text-center font-display text-body leading-snug text-ivory lg:text-h4">
                {s.name}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
