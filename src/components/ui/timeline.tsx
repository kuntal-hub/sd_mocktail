import { CheckIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Status timeline (DESIGN-SYSTEM §6.1): booking history for the owner, or the simplified customer
 * view (pass only the customer-facing entries). Each entry's time comes from a saved record, never
 * invented. "upcoming" entries are what happens next and have no time.
 */
export interface TimelineEntry {
  id: string;
  title: React.ReactNode;
  /** formatted date/time of the saved event */
  time?: React.ReactNode;
  detail?: React.ReactNode;
  state: "done" | "current" | "upcoming";
}

export function Timeline({ entries, className }: { entries: TimelineEntry[]; className?: string }) {
  return (
    <ol className={cn("relative flex flex-col", className)}>
      {entries.map((e, i) => (
        <li key={e.id} className="relative flex gap-4 pb-6 last:pb-0" aria-current={e.state === "current" ? "step" : undefined}>
          {i < entries.length - 1 ? (
            <span aria-hidden="true" className={cn("absolute top-7 bottom-0 left-[0.6875rem] w-0.5", e.state === "done" ? "bg-forest" : "bg-ivory-deep")} />
          ) : null}
          <span
            aria-hidden="true"
            className={cn(
              "relative z-10 mt-1 flex size-6 shrink-0 items-center justify-center rounded-full border-2",
              e.state === "done" && "border-forest bg-forest text-ivory",
              e.state === "current" && "border-forest bg-white",
              e.state === "upcoming" && "border-line-strong bg-white",
            )}
          >
            {e.state === "done" ? <CheckIcon className="size-3.5" strokeWidth={3} /> : null}
            {e.state === "current" ? <span className="size-2 rounded-full bg-forest" /> : null}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className={cn("font-medium", e.state === "upcoming" ? "text-charcoal-muted" : "text-charcoal")}>{e.title}</p>
            {e.time ? <p className="text-small text-charcoal-muted tabular-nums">{e.time}</p> : null}
            {e.detail ? <div className="text-small text-charcoal-muted">{e.detail}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
