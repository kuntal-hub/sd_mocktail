"use client";

import { Switch as SwitchPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer relative inline-flex h-6 w-11 shrink-0 items-center rounded-pill border border-line-strong bg-ivory-deep p-0.5",
        "after:absolute after:-inset-2.5 after:content-['']",
        "data-[state=checked]:border-forest data-[state=checked]:bg-forest disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="block size-[1.125rem] rounded-full bg-white shadow-[0_1px_2px_rgb(18_61_50/0.3)] transition-transform duration-120 ease-out data-[state=checked]:translate-x-5"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
