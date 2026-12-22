"use client";

import { Command as CommandPrimitive } from "cmdk";
import { CheckIcon, ChevronsUpDownIcon, SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { cn } from "@/lib/utils";
import { fieldBase } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

/**
 * Command list (cmdk) and Combobox: a searchable single choice (dish, vendor, customer).
 * Matching is done on the item's `keywords` too, so Bengali and English names both find an item.
 */
function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
  return <CommandPrimitive data-slot="command" className={cn("flex size-full flex-col overflow-hidden bg-white text-charcoal", className)} {...props} />;
}

function CommandInput({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div data-slot="command-input-wrapper" className="flex items-center gap-2 border-b border-line px-3">
      <SearchIcon className="size-4 shrink-0 text-charcoal-muted" aria-hidden="true" />
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn("flex h-11 w-full bg-transparent text-body outline-none placeholder:text-charcoal-muted disabled:opacity-50", className)}
        {...props}
      />
    </div>
  );
}

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
  return <CommandPrimitive.List data-slot="command-list" className={cn("max-h-72 scroll-py-1 overflow-x-hidden overflow-y-auto p-1", className)} {...props} />;
}

function CommandEmpty({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return <CommandPrimitive.Empty data-slot="command-empty" className={cn("px-3 py-6 text-center text-small text-charcoal-muted", className)} {...props} />;
}

function CommandGroup({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn("[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-caption [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-charcoal-muted", className)}
      {...props}
    />
  );
}

function CommandItem({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        "relative flex min-h-11 cursor-default items-center gap-2 rounded-crisp px-3 py-2 text-body outline-none select-none",
        "data-[selected=true]:bg-ivory-deep data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function CommandSeparator({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return <CommandPrimitive.Separator data-slot="command-separator" className={cn("-mx-1 my-1 h-px bg-line", className)} {...props} />;
}

export interface ComboboxOption {
  value: string;
  label: string;
  /** extra words to match: the other language's name, a code */
  keywords?: string[];
  description?: string;
  disabled?: boolean;
}

export interface ComboboxProps {
  options: ComboboxOption[];
  value: string | null;
  onValueChange: (value: string | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

function Combobox({ options, value, onValueChange, placeholder, searchPlaceholder, emptyText, className, ...rest }: ComboboxProps) {
  const t = useTranslations("ui");
  const [open, setOpen] = React.useState(false);
  const contentId = React.useId();
  const selected = options.find((o) => o.value === value) ?? null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={contentId}
          aria-haspopup="listbox"
          className={cn(fieldBase, "flex h-11 items-center justify-between gap-2 py-2 text-left", !selected && "text-charcoal-muted", className)}
          {...rest}
        >
          <span className="truncate">{selected?.label ?? placeholder ?? t("selectPlaceholder")}</span>
          <ChevronsUpDownIcon className="size-4 shrink-0 text-charcoal-muted" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent id={contentId} className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command>
          <CommandInput placeholder={searchPlaceholder ?? t("search")} />
          <CommandList>
            <CommandEmpty>{emptyText ?? t("noResults")}</CommandEmpty>
            {options.map((o) => (
              <CommandItem
                key={o.value}
                value={o.value}
                keywords={[o.label, ...(o.keywords ?? [])]}
                disabled={o.disabled}
                onSelect={() => {
                  onValueChange(o.value === value ? null : o.value);
                  setOpen(false);
                }}
              >
                <CheckIcon className={cn("size-4 shrink-0 text-forest", o.value === value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                <span className="flex flex-col">
                  <span>{o.label}</span>
                  {o.description ? <span className="text-small text-charcoal-muted">{o.description}</span> : null}
                </span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export { Combobox, Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator };
