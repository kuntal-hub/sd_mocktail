import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

/** One message about the whole form, read out when it appears. Renders nothing without text. */
export function FormMessage({
  tone = "error",
  children,
  className,
}: {
  tone?: "error" | "success";
  children?: React.ReactNode;
  className?: string;
}) {
  if (!children) return null;
  const Icon = tone === "error" ? CircleAlertIcon : CircleCheckIcon;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-crisp px-3 py-2.5 text-body",
        tone === "error" ? "bg-danger-bg text-danger" : "bg-success-bg text-success",
        className,
      )}
    >
      <Icon className="mt-1 size-4.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}
