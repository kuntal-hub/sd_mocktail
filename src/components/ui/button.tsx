import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Buttons (DESIGN-SYSTEM §2.3, §6.1). Flat pills, no gradients, no arrows appended.
 * - primary: forest on light surfaces; gold with forest text inside `.surface-forest`/`.surface-emerald`.
 * - secondary: outline. quiet: text only. danger: for destructive actions (always confirmed).
 * Heights: sm 36, md 44, lg 52 px; on touch screens every size is at least 44 px (A11Y-05).
 * Hover changes colour instantly; only transform and opacity animate (MOT-03).
 * `loading` keeps the button's width and its accessible name: the label stays (transparent, not hidden) and a spinner sits on top.
 */
const buttonVariants = cva(
  [
    "relative inline-flex shrink-0 items-center justify-center gap-2 rounded-pill font-sans font-medium whitespace-nowrap select-none",
    "transition-[transform,opacity] duration-120 ease-out active:scale-[0.98]",
    "disabled:pointer-events-none disabled:not-aria-busy:opacity-50 aria-busy:pointer-events-none",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[1.125em]",
  ],
  {
    variants: {
      variant: {
        primary: [
          "bg-forest text-ivory hover:bg-emerald",
          "in-[.surface-forest]:bg-gold in-[.surface-forest]:text-forest in-[.surface-forest]:hover:bg-ivory",
          "in-[.surface-emerald]:bg-gold in-[.surface-emerald]:text-forest in-[.surface-emerald]:hover:bg-ivory",
        ],
        secondary: [
          "border border-forest bg-transparent text-forest hover:bg-forest/6",
          "in-[.surface-forest]:border-gold in-[.surface-forest]:text-ivory in-[.surface-forest]:hover:bg-ivory/8",
          "in-[.surface-emerald]:border-gold in-[.surface-emerald]:text-ivory in-[.surface-emerald]:hover:bg-ivory/8",
        ],
        quiet: [
          "bg-transparent text-forest underline-offset-4 hover:underline",
          "in-[.surface-forest]:text-ivory in-[.surface-emerald]:text-ivory",
        ],
        danger: "bg-danger text-white hover:bg-danger/90",
      },
      size: {
        sm: "min-h-9 px-4 text-small pointer-coarse:min-h-11",
        md: "min-h-11 px-6 text-body",
        lg: "min-h-13 px-8 text-lead",
        icon: "size-11 p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ComponentProps<"button">, VariantProps<typeof buttonVariants> {
  /** render the child element (e.g. a link) with button styles */
  asChild?: boolean;
  /** shows a spinner and blocks clicks while the server works; the label still names the action */
  loading?: boolean;
}

function Button({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && !asChild ? (
        <>
          <span className="inline-flex items-center gap-2 opacity-0">{children}</span>
          <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <Spinner />
          </span>
        </>
      ) : (
        children
      )}
    </Comp>
  );
}

function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-5 animate-spin", className)} aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Icon-only button: an accessible name is required (DESIGN-SYSTEM §6.1). */
function IconButton({
  label,
  variant = "quiet",
  className,
  ...props
}: Omit<ButtonProps, "size" | "aria-label"> & { label: string }) {
  return <Button variant={variant} size="icon" aria-label={label} title={label} className={cn("no-underline hover:no-underline", className)} {...props} />;
}

export { Button, buttonVariants, IconButton, Spinner };
