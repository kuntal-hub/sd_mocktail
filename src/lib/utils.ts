import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge must know our custom theme scales, otherwise it treats `text-h2` (a size) and
 * `text-forest` (a colour) as the same kind of class and silently drops one.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["hero", "display", "h2", "h3", "h4", "lead", "body", "small", "caption"],
      radius: ["crisp", "panel", "pill", "arch"],
      shadow: ["float"],
      ease: ["pour"],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
