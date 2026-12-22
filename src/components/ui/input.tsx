import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Text fields (DESIGN-SYSTEM §3.4, §6.1): white, crisp 4 px corners, 44 px tall, 3:1 border.
 * The visible label lives in <Field>; never use a placeholder as the label.
 */
export const fieldBase = [
  "w-full min-w-0 rounded-crisp border border-line-strong bg-white px-3 font-sans text-body text-charcoal",
  "placeholder:text-charcoal-muted",
  "focus-visible:border-forest",
  "aria-invalid:border-danger aria-invalid:focus-visible:outline-danger",
  "disabled:cursor-not-allowed disabled:bg-ivory-deep disabled:text-charcoal-muted",
];

function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(fieldBase, "h-11 py-2 file:hidden", className)} {...props} />;
}

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn(fieldBase, "field-sizing-content min-h-28 py-2.5", className)} {...props} />;
}

export { Input, Textarea };
