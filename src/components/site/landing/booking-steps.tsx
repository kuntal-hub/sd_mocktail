"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { StageStill } from "./stage-still";
import type { StepKey } from "./step-keys";
import { useScene, useStage } from "./use-stage";

/**
 * How a booking goes (LP-10): over each step stands its object, and they come up one after another while
 * the gold line runs through them. The numbers are a real order.
 */
export function BookingSteps({ steps }: { steps: { key: StepKey; title: string; text: string }[] }) {
  const root = React.useRef<HTMLDivElement>(null);
  const host = React.useRef<HTMLDivElement>(null);
  const line = React.useRef<HTMLSpanElement>(null);
  const { mode, fail } = useStage();
  const [ready, setReady] = React.useState(false);
  useScene(root, mode, fail, async (signal) => {
    const [{ stepsStage }, { loadScrollTrigger }, { gsap }] = await Promise.all([
      import("@/components/three/stage/small-stages"),
      import("@/components/motion/scroll"),
      import("@/components/motion/gsap"),
    ]);
    const el = root.current!;
    const spots = [...el.querySelectorAll<HTMLElement>("[data-spot]")].map((spot) => ({ key: spot.dataset.spot as StepKey, el: spot }));
    const [stage, ScrollTrigger] = await Promise.all([stepsStage(host.current!, spots, { onLost: fail, signal }), loadScrollTrigger()]);
    if (!stage || signal.aborted) return;
    setReady(true);
    const tall = () => window.innerWidth < 1024;
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: "top 72%",
      end: () => (tall() ? "bottom 75%" : "top 18%"),
      onUpdate: ({ progress }) => {
        stage.show(progress);
        gsap.to(line.current, { [tall() ? "scaleY" : "scaleX"]: progress, duration: 0.4, ease: "power2.out", overwrite: true });
      },
      onRefresh: ({ progress }) => {
        gsap.set(line.current, tall() ? { scaleX: 1, scaleY: progress } : { scaleX: progress, scaleY: 1 });
        stage.show(progress);
      },
    });
    return () => {
      trigger.kill();
      gsap.set(line.current, { clearProps: "transform" });
      setReady(false);
    };
  });
  return (
    <div ref={root} data-stage={mode} className="relative mt-8 lg:mt-12">
      <span className="absolute top-20 bottom-20 left-15 w-px bg-gold/50 lg:top-26 lg:right-[10%] lg:bottom-auto lg:left-[10%] lg:h-px lg:w-auto" aria-hidden="true">
        <span ref={line} className="absolute -inset-x-px inset-y-0 origin-top bg-gold-ink lg:inset-x-0 lg:-inset-y-px lg:origin-left" />
      </span>
      <ol className="relative grid gap-6 lg:grid-cols-5 lg:gap-8">
        {steps.map((step, i) => (
          <li key={step.key} className="grid grid-cols-[7.5rem_1fr] items-center gap-5 lg:block lg:text-center">
            <div data-spot={step.key} className="aspect-square lg:mx-auto lg:h-52 lg:w-full" aria-hidden="true">
              <StageStill name={step.key} sizes="13rem" className={cn("mx-auto h-full", ready && "invisible")} />
            </div>
            <div className="lg:mt-4">
              <h3 className="font-display text-h4 text-forest">
                <span className="mr-2 text-gold-ink" aria-hidden="true">
                  {i + 1}
                </span>
                {step.title}
              </h3>
              <p className="mt-1 text-charcoal-muted">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div ref={host} className={cn("pointer-events-none absolute inset-0", mode === "3d" ? "" : "hidden")} aria-hidden="true" />
    </div>
  );
}
