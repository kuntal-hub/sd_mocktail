import { cn } from "@/lib/utils";
import type { Diet } from "../../constants";

export const DIET_CHOICES: { value: Diet; label: string }[] = [
  { value: "veg", label: "Vegetarian" },
  { value: "nonveg", label: "Non-vegetarian" },
];

/** The Indian food mark with its word, so it never depends on colour alone. */
export function DietMark({ diet }: { diet: Diet }) {
  const veg = diet === "veg";
  return (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", veg ? "text-success" : "text-danger")} aria-hidden="true">
        <rect x="1" y="1" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" />
        {veg ? <circle cx="8" cy="8" r="3.5" fill="currentColor" /> : <path d="M8 4l4 7.5H4z" fill="currentColor" />}
      </svg>
      {veg ? "Veg" : "Non-veg"}
    </span>
  );
}
