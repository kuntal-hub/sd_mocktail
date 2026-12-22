import type * as React from "react";
import { cn } from "@/lib/utils";

/** Placeholder block; give it the exact size of the content it stands for (MOT-07). */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" aria-hidden="true" className={cn("animate-pulse rounded-crisp bg-ivory-deep", className)} {...props} />;
}

export { Skeleton };
