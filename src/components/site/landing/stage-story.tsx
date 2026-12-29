"use client";

import * as React from "react";
import { AlponaRosette } from "@/components/brand/alpona";
import { SectionTitle, WRAP } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import type { ServiceKey } from "@/core/service-types";
import { Link } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import { isSide, roomBetween } from "./layout";
import { StageStill } from "./stage-still";
import { useScene, useStage } from "./use-stage";

export interface StoryService {
  id: string;
  slug: string;
  /** which object stands for it; null for a kind of service the owner added */
  art: ServiceKey | null;
  name: string;
  summary: string;
}

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));

/**
 * The first screen and "What we do" (LP-01, LP-02) as one scene: a celebration on a round stage that
 * the visitor can turn. Scrolling flies the camera down to it, and each service comes to the front in
 * turn. Without 3D the same words stand in the page one after the other, with drawn pictures.
 */
export function StageStory({
  title,
  lead,
  actions,
  services,
  texts,
}: {
  title: string;
  lead: string;
  actions: React.ReactNode;
  services: StoryService[];
  texts: { still: string; hint: string; what: string; whatLead: string; all: string };
}) {
  const root = React.useRef<HTMLElement>(null);
  const pin = React.useRef<HTMLDivElement>(null);
  const host = React.useRef<HTMLDivElement>(null);
  const copy = React.useRef<HTMLDivElement>(null);
  const panel = React.useRef<HTMLDivElement>(null);
  const tip = React.useRef<HTMLDivElement>(null);
  const bar = React.useRef<HTMLSpanElement>(null);
  const [active, setActive] = React.useState(0);
  const [ready, setReady] = React.useState(false);
  const { mode, fail } = useStage();
  /** Set by the scene: brings a service to the front for as long as it is pointed at. */
  const look = React.useRef<(i: number | null) => void>(() => {});
  const goTo = React.useRef<(i: number | null) => void>(() => {});

  useScene(root, mode, fail, async (signal) => {
    const [{ grandStage }, { glide, loadScrollTrigger }, { gsap }] = await Promise.all([
      import("@/components/three/stage/grand-stage"),
      import("@/components/motion/scroll"),
      import("@/components/motion/gsap"),
    ]);
    const [section, frame, canvas] = [root.current!, pin.current!, host.current!];
    const [stage] = await Promise.all([grandStage(canvas, services.map((s) => s.art), { onLost: fail, signal }), loadScrollTrigger()]);
    if (!stage || signal.aborted) return;
    const lines = [...panel.current!.querySelectorAll<HTMLElement>("li")];
    const measure = () => {
      const h = frame.offsetHeight;
      const near = roomBetween(panel.current!.querySelector<HTMLElement>("[data-head]"), lines, h);
      stage.fit(isSide() ? "side" : { whole: roomBetween(copy.current, 44, h), near });
      frame.style.setProperty("--head", `${near[0] * h}px`);
      frame.style.setProperty("--foot", `${(1 - near[1]) * h}px`);
    };
    measure();
    const sizes = new ResizeObserver(measure);
    for (const el of [frame, copy.current!, ...lines]) sizes.observe(el);
    setReady(true);

    const dive = () => frame.offsetHeight * 0.85;
    const all = () => Math.max(1, section.offsetHeight - frame.offsetHeight);
    const step = () => (all() - dive()) / Math.max(1, services.length);
    /** where the frame begins to stick under the header */
    const start = () => section.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(frame).top) || 0);

    /** where the scrolling has come to; the stage turns along with it, and rests at every service */
    let scrolled = 0;
    let pointed: number | null = null;
    const show = () => {
      const at = pointed ?? scrolled;
      const near = stage.shot.value > 0.3;
      stage.focus(near ? at : -1);
      frame.toggleAttribute("data-near", near);
      setActive(Math.round(at));
    };
    const context = gsap.context(() => {
      gsap
        .timeline({ scrollTrigger: { start, end: () => start() + dive(), scrub: 0.7, invalidateOnRefresh: true }, onUpdate: show, defaults: { ease: "none" } })
        .to(stage.shot, { value: 1, duration: 1 }, 0)
        .to(copy.current, { opacity: 0, y: -80, duration: 0.42, ease: "power1.in" }, 0)
        .fromTo(panel.current, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.4, ease: "power1.out" }, 0.6);
      gsap.to(bar.current, { scaleX: 1, ease: "none", scrollTrigger: { start: () => start() + dive(), end: () => start() + all(), scrub: 0.3, invalidateOnRefresh: true } });
      gsap.to({}, {
        scrollTrigger: {
          start,
          end: () => start() + all(),
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const y = self.progress * all();
            const inside = y > dive() * 0.55;
            panel.current?.toggleAttribute("data-open", inside);
            copy.current?.toggleAttribute("data-gone", inside);
            const at = clamp((y - dive()) / step(), services.length);
            const i = Math.min(services.length - 1, Math.floor(at));
            const k = i === services.length - 1 ? 0 : clamp((at - i - 0.5) / 0.5, 1);
            const next = i + k * k * (3 - 2 * k);
            if (next !== scrolled) {
              if (Math.round(next) !== Math.round(scrolled)) pointed = null;
              scrolled = next;
              show();
            }
          },
        },
      });
    }, section);

    look.current = (i) => {
      pointed = i;
      show();
    };
    goTo.current = (i) => glide(i === null ? start() : start() + dive() + step() * (i + 0.25), i === null ? 0.7 : 1.4);

    // Turn it by hand, point at things, tap them.
    let down: { x: number; y: number; moved: boolean; id: number } | null = null;
    let last = { x: 0, t: 0, speed: 0 };
    const tipX = gsap.quickTo(tip.current, "x", { duration: 0.25, ease: "power3" });
    const tipY = gsap.quickTo(tip.current, "y", { duration: 0.25, ease: "power3" });
    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const whole = () => stage.shot.value < 0.3;
    const point = (i: number, x = 0, y = 0) => {
      stage.hover(i);
      canvas.style.cursor = i >= 0 ? "pointer" : whole() ? "grab" : "";
      const label = tip.current;
      if (!label) return;
      label.toggleAttribute("data-on", i >= 0 && whole());
      if (i < 0) return;
      label.textContent = services[i]!.name;
      tipX(x);
      tipY(y - 26);
    };
    const onDown = (e: PointerEvent) => {
      if (e.button) return;
      down = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
      last = { x: e.clientX, t: e.timeStamp, speed: 0 };
    };
    const onMove = (e: PointerEvent) => {
      const at = local(e);
      if (!down) {
        if (e.pointerType !== "touch") point(stage.at(at.x, at.y), at.x, at.y);
        return;
      }
      if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) {
        down.moved = true;
        canvas.setPointerCapture(down.id);
        point(-1);
      }
      if (!down.moved || !whole()) return;
      canvas.style.cursor = "grabbing";
      const dx = e.clientX - last.x;
      const dt = Math.max(1, e.timeStamp - last.t);
      last = { x: e.clientX, t: e.timeStamp, speed: last.speed * 0.6 + ((dx / dt) * 1000) * 0.4 };
      stage.drag(dx);
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const { moved } = down;
      down = null;
      if (moved) {
        stage.release(whole() ? last.speed : 0);
        canvas.style.cursor = whole() ? "grab" : "";
        return;
      }
      const at = local(e);
      const i = stage.at(at.x, at.y);
      if (i < 0) return;
      stage.poke(i);
      if (whole()) gsap.delayedCall(0.35, () => goTo.current(i));
    };
    const onCancel = () => {
      if (down?.moved) stage.release(0);
      down = null;
    };
    const onLeave = () => !down && point(-1);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onCancel);
    canvas.addEventListener("pointerleave", onLeave);
    return () => {
      sizes.disconnect();
      context.revert();
      look.current = () => {};
      goTo.current = () => {};
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      canvas.removeEventListener("pointerleave", onLeave);
      setReady(false);
    };
  });

  const is3d = mode === "3d";
  return (
    <section
      ref={root}
      data-stage={mode}
      data-ready={ready || undefined}
      className="surface-forest relative data-[stage=3d]:h-[calc(185svh+var(--n)*40svh)]"
      style={{ "--n": services.length } as React.CSSProperties}
    >
      <div ref={pin} className="relative overflow-x-clip in-data-[stage=3d]:sticky in-data-[stage=3d]:top-16 in-data-[stage=3d]:h-[calc(100svh-4rem)] in-data-[stage=3d]:overflow-clip lg:in-data-[stage=3d]:top-18 lg:in-data-[stage=3d]:h-[calc(100svh-4.5rem)]">
        <div ref={host} className="absolute inset-0 hidden touch-pan-y select-none in-data-[stage=3d]:block" aria-hidden="true" />
        {is3d && !ready ? (
          <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-24 side:items-center side:justify-end side:pr-[20vw] side:pb-0" aria-hidden="true">
            <AlponaRosette className="size-28 animate-[spin_9s_linear_infinite] text-gold/80 lg:size-44" /* on-dark */ />
          </div>
        ) : null}

        <div className="pointer-events-none relative h-[calc(100svh-4rem)] max-h-240 min-h-136 side:min-h-80 in-data-[stage=3d]:absolute in-data-[stage=3d]:inset-0 in-data-[stage=3d]:h-full in-data-[stage=3d]:max-h-none in-data-[stage=3d]:min-h-0 lg:h-[calc(100svh-4.5rem)]">
          {mode === "still" ? (
            <div className="absolute inset-x-0 bottom-0 flex h-1/2 justify-center side:right-0 side:left-auto side:h-full side:w-[56%] side:items-center">
              <picture className="contents">
                <source type="image/avif" srcSet="/stage/hero-720.avif 720w, /stage/hero-1440.avif 1440w" sizes="(min-width: 1024px) 56vw, 100vw" />
                <img src="/stage/hero-1080.webp" alt={texts.still} width={1440} height={1200} decoding="async" className="h-full w-auto max-w-none object-contain side:h-auto side:w-full" />
              </picture>
            </div>
          ) : null}
          <div ref={copy} className={cn(WRAP, "relative pt-8 data-gone:invisible side:flex side:h-full side:flex-col side:justify-center side:pt-0 side:pb-10 low:pt-5 low:side:pt-0 low:side:pb-2")} onFocus={() => copy.current?.hasAttribute("data-gone") && goTo.current(null)}>
            <h1 className="max-w-[11ch] font-display text-hero text-balance">{title}</h1>
            <p className="mt-4 max-w-lg text-lead text-ivory/90 side:max-w-[42vw] roomy:mt-6 roomy:max-w-md low:mt-3 low:text-body">{lead}</p>
            <div className="pointer-events-auto mt-6 flex flex-wrap gap-3 roomy:mt-8 lg:gap-4 low:mt-4 low:gap-2">{actions}</div>
          </div>
          {is3d ? (
            <p className={cn("absolute bottom-4 left-1/2 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-pill bg-forest/90 px-4 py-1.5 text-center text-small text-ivory transition-opacity duration-700 in-data-near:opacity-0 in-data-near:duration-200 max-sm:group-has-data-language-prompt/site:bottom-20 side:left-[71%] side:max-w-[50vw]", !ready && "opacity-0")} data-hint="">
              {texts.hint}
            </p>
          ) : null}
        </div>

        <div
          ref={tip}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 z-10 -translate-1/2 rounded-pill bg-ivory px-4 py-1.5 font-medium text-forest opacity-0 transition-opacity duration-150 data-on:opacity-100"
        />

        <div
          ref={panel}
          aria-labelledby="what-we-do"
          role="group"
          data-panel=""
          className="relative in-data-[stage=3d]:pointer-events-none in-data-[stage=3d]:absolute in-data-[stage=3d]:inset-0 in-data-[stage=3d]:opacity-0"
          onFocus={() => {
            if (is3d && panel.current && !panel.current.hasAttribute("data-open")) goTo.current(0);
          }}
          onPointerLeave={() => is3d && look.current(null)}
        >
          <div className="absolute inset-y-0 left-0 hidden w-[52%] bg-linear-to-r from-forest from-45% to-transparent side:in-data-[stage=3d]:block" aria-hidden="true" />
          <div className="absolute inset-x-0 bottom-0 hidden h-[calc(var(--foot,14rem)+4rem)] bg-[linear-gradient(to_top,var(--color-forest)_calc(100%-6rem),transparent)] in-data-[stage=3d]:block side:in-data-[stage=3d]:hidden" aria-hidden="true" />
          <div className="absolute inset-x-0 top-0 hidden h-[calc(var(--head,6rem)+3rem)] bg-[linear-gradient(to_bottom,var(--color-forest)_calc(100%-4rem),transparent)] in-data-[stage=3d]:block side:in-data-[stage=3d]:hidden" aria-hidden="true" />
          <div className={cn(WRAP, "relative pt-10 pb-16 in-data-[stage=3d]:flex in-data-[stage=3d]:h-full in-data-[stage=3d]:flex-col in-data-[stage=3d]:pt-5 in-data-[stage=3d]:pb-6 roomy:in-data-[stage=3d]:justify-center roomy:in-data-[stage=3d]:pt-2 roomy:in-data-[stage=3d]:pb-18 low:side:in-data-[stage=3d]:pt-4")}>
            <div data-head="">
              <SectionTitle id="what-we-do" lead={texts.whatLead} className="roomy:in-data-[stage=3d]:max-w-sm low:in-data-[stage=3d]:[&_p]:hidden">
                {texts.what}
              </SectionTitle>
            </div>
            <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-8 in-data-[stage=3d]:mt-0 in-data-[stage=3d]:block roomy:in-data-[stage=3d]:mt-5">
              {services.map((s, i) => (
                <li
                  key={s.id}
                  data-active={i === active || undefined}
                  className="group/line in-data-[stage=3d]:absolute in-data-[stage=3d]:inset-x-4 in-data-[stage=3d]:bottom-22 in-data-[stage=3d]:translate-y-3 in-data-[stage=3d]:opacity-0 in-data-[stage=3d]:transition-[opacity,translate] in-data-[stage=3d]:duration-150 in-data-[stage=3d]:data-active:translate-y-0 in-data-[stage=3d]:data-active:opacity-100 in-data-[stage=3d]:data-active:delay-150 in-data-[stage=3d]:data-active:duration-500 in-data-[stage=3d]:data-active:ease-out sm:in-data-[stage=3d]:inset-x-6 lg:in-data-[stage=3d]:inset-x-10 side:in-data-[stage=3d]:right-auto side:in-data-[stage=3d]:bottom-1/4 side:in-data-[stage=3d]:max-w-[44vw] low:side:in-data-[stage=3d]:bottom-20 roomy:in-data-[stage=3d]:static roomy:in-data-[stage=3d]:max-w-none roomy:in-data-[stage=3d]:translate-none roomy:in-data-[stage=3d]:opacity-100 roomy:in-data-[stage=3d]:transition-none"
                  onPointerEnter={(e) => is3d && e.pointerType === "mouse" && look.current(i)}
                  onFocus={() => is3d && look.current(i)}
                >
                  <Link
                    href={`/services/${s.slug}`}
                    className="block rounded-crisp in-data-[stage=3d]:inline-flex in-data-[stage=3d]:min-h-11 in-data-[stage=3d]:items-center in-data-[stage=3d]:group-data-active/line:pointer-events-auto roomy:in-data-[stage=3d]:pointer-events-auto roomy:in-data-[stage=3d]:h-[min(2.75rem,calc((100svh-21.5rem)/var(--n)))] roomy:in-data-[stage=3d]:min-h-0"
                  >
                    <span className="block aspect-square rounded-panel bg-emerald in-data-[stage=3d]:hidden">
                      <StageStill name={s.art ?? "custom"} className="size-full p-3" />
                    </span>
                    <span
                      className="mt-3 block font-display text-h4 underline-offset-4 group-hover/line:underline in-data-[stage=3d]:mt-0 in-data-[stage=3d]:text-h2 roomy:in-data-[stage=3d]:origin-left roomy:in-data-[stage=3d]:text-h4 roomy:in-data-[stage=3d]:text-ivory/75 roomy:in-data-[stage=3d]:transition-transform roomy:in-data-[stage=3d]:duration-300 roomy:in-data-[stage=3d]:ease-out roomy:in-data-[stage=3d]:group-data-active/line:translate-x-4 roomy:in-data-[stage=3d]:group-data-active/line:scale-[1.22] roomy:in-data-[stage=3d]:group-data-active/line:text-gold" /* on-dark */
                    >
                      {s.name}
                    </span>
                  </Link>
                  {s.summary ? (
                    <p className="mt-1 text-ivory/85 in-data-[stage=3d]:min-h-14 in-data-[stage=3d]:text-lead low:in-data-[stage=3d]:min-h-0 low:in-data-[stage=3d]:text-body roomy:in-data-[stage=3d]:absolute roomy:in-data-[stage=3d]:bottom-10 roomy:in-data-[stage=3d]:left-[calc(70vw-(100vw-min(100vw,80rem))/2)] roomy:in-data-[stage=3d]:min-h-0 roomy:in-data-[stage=3d]:w-max roomy:in-data-[stage=3d]:max-w-md roomy:in-data-[stage=3d]:-translate-x-1/2 roomy:in-data-[stage=3d]:translate-y-3 roomy:in-data-[stage=3d]:rounded-pill roomy:in-data-[stage=3d]:bg-forest roomy:in-data-[stage=3d]:px-6 roomy:in-data-[stage=3d]:py-2.5 roomy:in-data-[stage=3d]:text-center roomy:in-data-[stage=3d]:text-ivory roomy:in-data-[stage=3d]:opacity-0 roomy:in-data-[stage=3d]:transition-[opacity,transform] roomy:in-data-[stage=3d]:duration-300 roomy:in-data-[stage=3d]:group-data-active/line:translate-y-0 roomy:in-data-[stage=3d]:group-data-active/line:opacity-100">
                      {s.summary}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="mt-10 flex items-center gap-6 in-data-[stage=3d]:mt-auto roomy:in-data-[stage=3d]:mt-5">
              <Button asChild variant="secondary" className="pointer-events-auto">
                <Link href="/services">{texts.all}</Link>
              </Button>
              <span className="hidden h-0.5 w-28 overflow-hidden rounded-pill bg-ivory/20 in-data-[stage=3d]:block" aria-hidden="true">
                <span ref={bar} className="block h-full origin-left scale-x-0 bg-gold" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
