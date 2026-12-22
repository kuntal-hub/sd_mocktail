import { cva, type VariantProps } from "class-variance-authority";
import { CircleAlertIcon, CircleCheckIcon, CircleDotIcon, CircleXIcon, ClockIcon, InfoIcon, type LucideIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Badge: a small neutral tag (counts, categories). StatusPill: a status, always label + icon +
 * colour, never colour alone (DESIGN-SYSTEM §2.2).
 */
const badgeVariants = cva("inline-flex w-fit shrink-0 items-center gap-1 rounded-crisp px-2 py-0.5 text-caption font-medium whitespace-nowrap", {
  variants: {
    variant: {
      neutral: "bg-ivory-deep text-charcoal",
      outline: "border border-line-strong text-charcoal",
      forest: "bg-forest text-ivory",
      gold: "bg-gold text-forest",
    },
  },
  defaultVariants: { variant: "neutral" },
});

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral" | "pending";

const TONE: Record<StatusTone, { className: string; icon: LucideIcon }> = {
  success: { className: "bg-success-bg text-success", icon: CircleCheckIcon },
  warning: { className: "bg-warning-bg text-warning", icon: CircleAlertIcon },
  danger: { className: "bg-danger-bg text-danger", icon: CircleXIcon },
  info: { className: "bg-info-bg text-info", icon: InfoIcon },
  pending: { className: "bg-warning-bg text-warning", icon: ClockIcon },
  neutral: { className: "bg-ivory-deep text-charcoal", icon: CircleDotIcon },
};

function StatusPill({ tone, children, icon, className }: { tone: StatusTone; children: React.ReactNode; icon?: LucideIcon; className?: string }) {
  const { className: toneClass, icon: DefaultIcon } = TONE[tone];
  const Icon = icon ?? DefaultIcon;
  return (
    <span data-slot="status-pill" data-tone={tone} className={cn("inline-flex w-fit items-center gap-1.5 rounded-crisp px-2 py-1 text-small font-medium", toneClass, className)}>
      <Icon className="size-4 shrink-0" aria-hidden="true" strokeWidth={2} />
      {children}
    </span>
  );
}

export { Badge, badgeVariants, StatusPill };
