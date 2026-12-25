"use client";

import * as React from "react";
import { AlponaFrame } from "@/components/brand/alpona";

/** What the server has saved, said once it is saved. Takes the focus so it is read out. */
export function DonePanel({ title, children }: { title: string; children: React.ReactNode }) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => ref.current?.focus(), []);
  return (
    <AlponaFrame className="rounded-panel bg-white" ornamentClassName="text-gold-ink">
      <div className="flex flex-col items-start gap-4">
        <h2 ref={ref} tabIndex={-1} className="font-display text-h3 text-forest outline-none">
          {title}
        </h2>
        {children}
      </div>
    </AlponaFrame>
  );
}
