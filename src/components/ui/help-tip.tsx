"use client";

import { CircleHelpIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

/**
 * HelpTip: a definition behind a small "?" (finance terms, price fields). A popover, not a tooltip,
 * so it opens with a tap on phones and stays open while it is read.
 */
export function HelpTip({ children, label, className }: { children: React.ReactNode; label?: string; className?: string }) {
  const t = useTranslations("ui");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label ?? t("help")}
          className={cn("relative inline-flex size-5 items-center justify-center rounded-full align-middle text-charcoal-muted hover:text-forest after:absolute after:-inset-3 after:content-['']", className)}
        >
          <CircleHelpIcon className="size-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="text-small">
        {children}
      </PopoverContent>
    </Popover>
  );
}
