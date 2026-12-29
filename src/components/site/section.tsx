import type * as React from "react";
import { MeniscusEdge } from "@/components/brand/alpona";
import { cn } from "@/lib/utils";

/** Page width and side margins of the public website (DESIGN-SYSTEM §3.3). */
export const WRAP = "mx-auto w-full max-w-content px-4 sm:px-6 lg:px-10";

/**
 * A section title hung from a fine gold line, the way Bengali letters hang from their matra. The one
 * heading style of the public pages.
 */
export function SectionTitle({ id, children, lead, className }: { id?: string; children: React.ReactNode; lead?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("max-w-measure", className)}>
      <h2 id={id} className="relative inline-block pt-3 font-display text-h2 text-forest in-[.surface-forest]:text-ivory">
        <span className="matra absolute inset-x-0 top-0 h-px bg-gold" aria-hidden="true" />
        {children}
      </h2>
      {lead ? <p className="mt-3 text-lead text-charcoal-muted in-[.surface-forest]:text-ivory/85">{lead}</p> : null}
    </div>
  );
}

export function Section({ id, labelledBy, className, children }: { id?: string; labelledBy?: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn(WRAP, "py-14 max-lg:far-down lg:py-24", className)}>
      {children}
    </section>
  );
}

/**
 * The top of every inner page: still inside the glass, then the surface (§1.1). `stage` is a 3D object
 * beside the title, `band` one across the whole width under it.
 */
export function PageTop({ title, lead, stage, band, children }: { title: string; lead?: React.ReactNode; stage?: React.ReactNode; band?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <>
      <div className="surface-forest overflow-x-clip">
        <div className={cn(WRAP, "pt-10 pb-6 lg:pt-16 lg:pb-8", stage && "md:grid md:grid-cols-[6fr_5fr] md:items-center md:gap-x-6 md:pt-4 md:pb-2 lg:gap-x-10 lg:pt-6 lg:pb-2 side:grid side:grid-cols-[6fr_5fr] side:items-center side:gap-x-6 low:pt-6")}>
          <div>
            <h1 className="max-w-4xl font-display text-display">{title}</h1>
            {lead ? <p className="mt-4 max-w-measure text-lead text-ivory/85">{lead}</p> : null}
            {children}
          </div>
          {stage}
        </div>
        {band}
      </div>
      <MeniscusEdge from="forest" to="ivory" />
    </>
  );
}
