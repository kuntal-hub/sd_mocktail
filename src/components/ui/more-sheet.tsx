"use client";

import { EllipsisIcon, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { Dialog, DialogClose, DialogTitle, DialogTrigger, SheetContent } from "./dialog";

/**
 * MoreSheet: the mobile bottom-nav "More" item. Opens a bottom sheet with the remaining sections.
 * PanelShell (Phase 2) passes its overflow items here.
 */
export interface MoreItem {
  href: string;
  label: string;
  icon: LucideIcon;
  current?: boolean;
}

export function MoreSheet({
  items,
  linkAs: LinkEl = "a",
  className,
}: {
  items: MoreItem[];
  linkAs?: React.ElementType<{ href: string; className?: string; children?: React.ReactNode; "aria-current"?: "page" }>;
  className?: string;
}) {
  const t = useTranslations("ui");
  return (
    <Dialog>
      <DialogTrigger className={cn("flex min-h-14 min-w-16 flex-col items-center justify-center gap-0.5 text-caption text-charcoal-muted", className)}>
        <EllipsisIcon className="size-6" aria-hidden="true" />
        {t("more")}
      </DialogTrigger>
      <SheetContent side="bottom">
        <DialogTitle className="text-h4">{t("more")}</DialogTitle>
        <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {items.map(({ href, label, icon: Icon, current }) => (
            <li key={href}>
              {/* The shell stays when the page changes, so the sheet has to be told to close. */}
              <DialogClose asChild>
                <LinkEl
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={cn("flex min-h-12 items-center gap-3 rounded-crisp px-3 text-body", current ? "bg-ivory-deep font-medium text-forest" : "text-charcoal hover:bg-ivory")}
                >
                  <Icon className="size-5 text-forest" aria-hidden="true" />
                  {label}
                </LinkEl>
              </DialogClose>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Dialog>
  );
}
