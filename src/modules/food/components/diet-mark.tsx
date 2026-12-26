import { cn } from "@/lib/utils";
import type { Diet } from "../constants";

/** The Indian food mark. Its word stands beside it or in `label`, so it never depends on colour alone. */
export function DietMark({ diet, label, className }: { diet: Diet; label?: string; className?: string }) {
  const veg = diet === "veg";
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", veg ? "text-success" : "text-danger", className)} {...a11y}>
      <rect x="1" y="1" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {veg ? <circle cx="8" cy="8" r="3.5" fill="currentColor" /> : <path d="M8 4l4 7.5H4z" fill="currentColor" />}
    </svg>
  );
}
