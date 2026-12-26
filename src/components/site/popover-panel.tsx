"use client";

import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A menu that the browser itself opens and closes (the popover attribute): Esc, a tap outside and the
 * button all work before any script has loaded. The script only closes it after a link was chosen,
 * because the header stays in place between pages.
 */
export function PopoverPanel({ id, className, children }: { id: string; className?: string; children: React.ReactNode }) {
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- listens for clicks on the links inside
    <div
      id={id}
      popover="auto"
      className={cn("inset-auto border-0 p-0", className)}
      onClick={(e) => {
        if ((e.target as Element).closest("a")) e.currentTarget.hidePopover();
      }}
    >
      {children}
    </div>
  );
}
