"use client";

import * as React from "react";
import type { EventTypeKey } from "@/components/brand/illustrations/event-types";
import { SectionTitle, WRAP } from "@/components/site/section";
import { Link } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import { StageStill } from "./stage-still";
import { useScene, useStage } from "./use-stage";

export interface Day {
  id: string;
  slug: string;
  art: EventTypeKey | null;
  name: string;
  text: string;
  /** "See … pictures", only when there are real ones */
  gallery: string | null;
}

/** The part of the window one day takes on its way past. The arches keep the same distance. */
const stride = () => (window.innerWidth >= 1024 ? 0.86 : 1);

/**
 * The days we help with (LP-06): the visitor walks past six arches, and the words of each day move with
 * its arch. Without 3D: a list with drawn pictures.
 */
export function DaysStreet({ title, lead, days }: { title: string; lead: string; days: Day[] }) {
  const root = React.useRef<HTMLDivElement>(null);
  const pin = React.useRef<HTMLDivElement>(null);
  const host = React.useRef<HTMLDivElement>(null);
  const track = React.useRef<HTMLUListElement>(null);
  const { mode, fail } = useStage();
  const goTo = React.useRef<(i: number) => void>(() => {});

  useScene(root, mode, fail, async (signal) => {
    const [{ daysStage }, { loadScrollTrigger }, { gsap }] = await Promise.all([
      import("@/components/three/stage/small-stages"),
      import("@/components/motion/scroll"),
      import("@/components/motion/gsap"),
    ]);
    const [stage, ScrollTrigger] = await Promise.all([daysStage(host.current!, days.map((d) => d.art), stride, { onLost: fail, signal }), loadScrollTrigger()]);
    if (!stage || signal.aborted) return;
    const [section, frame, row] = [root.current!, pin.current!, track.current!];
    const last = days.length - 1;
    const move = gsap.quickSetter(row, "x", "px");
    const place = () => move(-stage.along.value * stride() * window.innerWidth);
    const trigger = ScrollTrigger.create({
      trigger: section,
      start: () => `top ${parseFloat(getComputedStyle(frame).top) || 0}px`,
      end: () => `+=${Math.max(1, section.offsetHeight - frame.offsetHeight)}`,
      onUpdate: ({ progress }) => {
        // It rests in front of every arch and walks quickly between two.
        const at = progress * last;
        const i = Math.min(last, Math.floor(at));
        const k = Math.min(1, Math.max(0, (at - i - 0.22) / 0.56));
        gsap.to(stage.along, { value: i + k * k * (3 - 2 * k), duration: 0.55, ease: "power2.out", overwrite: true, onUpdate: place });
      },
      onRefresh: place,
    });
    goTo.current = (i) => window.scrollTo(0, trigger.start + ((trigger.end - trigger.start) * i) / Math.max(1, last));
    return () => {
      goTo.current = () => {};
      gsap.killTweensOf(stage.along);
      trigger.kill();
      gsap.set(row, { clearProps: "transform" });
    };
  });

  const is3d = mode === "3d";
  return (
    <div ref={root} data-stage={mode} className="surface-forest relative data-[stage=3d]:h-[calc(100svh+(var(--n)-1)*62svh)]" style={{ "--n": days.length } as React.CSSProperties}>
      <div ref={pin} className="relative in-data-[stage=3d]:sticky in-data-[stage=3d]:top-16 in-data-[stage=3d]:h-[calc(100svh-4rem)] in-data-[stage=3d]:overflow-clip lg:in-data-[stage=3d]:top-18 lg:in-data-[stage=3d]:h-[calc(100svh-4.5rem)]">
        <div ref={host} className="absolute inset-0 hidden in-data-[stage=3d]:block" aria-hidden="true" />
        <div className="absolute inset-x-0 bottom-0 hidden h-2/5 bg-linear-to-t from-forest from-60% to-transparent in-data-[stage=3d]:block lg:in-data-[stage=3d]:hidden" aria-hidden="true" />
        <div className={cn(WRAP, "relative pt-10 in-data-[stage=3d]:pt-4 lg:in-data-[stage=3d]:pt-12")}>
          <SectionTitle id="celebrations" lead={lead}>
            {title}
          </SectionTitle>
        </div>
        <ul
          ref={track}
          className="mx-auto mt-8 grid w-full max-w-content grid-cols-2 gap-x-4 gap-y-10 px-4 pb-12 sm:grid-cols-3 sm:gap-x-6 sm:px-6 lg:px-10 in-data-[stage=3d]:absolute in-data-[stage=3d]:inset-y-0 in-data-[stage=3d]:left-0 in-data-[stage=3d]:mt-0 in-data-[stage=3d]:flex in-data-[stage=3d]:max-w-none in-data-[stage=3d]:gap-0 in-data-[stage=3d]:p-0 sm:in-data-[stage=3d]:gap-0 sm:in-data-[stage=3d]:px-0 lg:in-data-[stage=3d]:px-0"
        >
          {days.map((d, i) => (
            <li
              key={d.id}
              onFocus={() => is3d && goTo.current(i)}
              className="in-data-[stage=3d]:flex in-data-[stage=3d]:w-screen in-data-[stage=3d]:shrink-0 in-data-[stage=3d]:flex-col in-data-[stage=3d]:justify-end in-data-[stage=3d]:px-4 in-data-[stage=3d]:pb-24 sm:in-data-[stage=3d]:px-6 lg:in-data-[stage=3d]:w-[86vw] lg:in-data-[stage=3d]:justify-center lg:in-data-[stage=3d]:pt-24 lg:in-data-[stage=3d]:pb-0 lg:in-data-[stage=3d]:pl-[max(2.5rem,calc((100vw-80rem)/2+2.5rem))]"
            >
              <span className="flex aspect-4/5 items-end overflow-hidden rounded-arch bg-emerald in-data-[stage=3d]:hidden">
                <StageStill name={d.art ?? "reception"} className="aspect-square w-full p-2" />
              </span>
              <h3 className="mt-4 font-display text-h4 in-data-[stage=3d]:mt-0 in-data-[stage=3d]:text-display">{d.name}</h3>
              {d.text ? <p className="mt-2 max-w-measure text-ivory/85 max-sm:not-in-data-[stage=3d]:hidden in-data-[stage=3d]:text-lead in-data-[stage=3d]:text-ivory/90 lg:in-data-[stage=3d]:mt-4 lg:in-data-[stage=3d]:max-w-sm">{d.text}</p> : null}
              {d.gallery ? (
                <Link href={{ pathname: "/gallery", query: { event: d.slug } }} className="mt-2 inline-flex min-h-11 items-center self-start underline underline-offset-4">
                  {d.gallery}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
