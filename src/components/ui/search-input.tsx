"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { fieldBase } from "./input";

/** Search field with a clear button. Pair with a debounced URL update for server-side search. */
export function SearchInput({
  value,
  onValueChange,
  className,
  placeholder,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "value" | "onChange"> & { value: string; onValueChange: (value: string) => void }) {
  const t = useTranslations("ui");
  return (
    <div role="search" className={cn("relative w-full", className)}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-charcoal-muted" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={placeholder ?? t("search")}
        aria-label={props["aria-label"] ?? placeholder ?? t("search")}
        className={cn(fieldBase, "h-11 pr-11 pl-9 [&::-webkit-search-cancel-button]:hidden")}
        {...props}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onValueChange("")}
          aria-label={t("clearSearch")}
          className="absolute top-0 right-0 flex size-11 items-center justify-center text-charcoal-muted hover:text-forest"
        >
          <XIcon className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/** FilterBar: search plus filters in one row on desktop; stacks on small screens. */
export function FilterBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end [&>*]:md:w-auto [&>*:first-child]:md:min-w-64 [&>*:first-child]:md:flex-1", className)}>{children}</div>;
}
