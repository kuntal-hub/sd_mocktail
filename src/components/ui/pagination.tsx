import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Page links for long lists (LIM-01: lists are always paginated). Server-rendered: every page is a
 * real link built by `hrefFor`, so it works without JavaScript. Shows first, last, current ±1.
 * Sized by its container, not the screen, so it never wraps inside a narrow card:
 * under 20rem only previous / current / next; page numbers from 20rem; "Previous"/"Next" words from 32rem.
 */
export interface PaginationProps {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
  className?: string;
  /** the link component (e.g. next-intl Link); defaults to <a> */
  linkAs?: React.ElementType<{ href: string; className?: string; children?: React.ReactNode; "aria-label"?: string; "aria-current"?: "page" }>;
}

export function pageWindow(page: number, total: number): (number | "gap")[] {
  const keep = new Set([1, total, page - 1, page, page + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1]! > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

const item = "inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-pill px-2 text-body tabular-nums";

export function Pagination({ page, totalPages, hrefFor, className, linkAs: LinkEl = "a" }: PaginationProps) {
  const t = useTranslations("ui");
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={t("pagination")} className={cn("@container flex flex-col gap-2", className)}>
      <p className="text-small text-charcoal-muted">{t("pageOf", { page, total: totalPages })}</p>
      <ul className="flex flex-nowrap items-center gap-1">
        <li>
          {page > 1 ? (
            <LinkEl href={hrefFor(page - 1)} aria-label={t("goToPreviousPage")} className={cn(item, "text-forest hover:bg-ivory-deep @lg:pr-3")}>
              <ChevronLeftIcon className="size-5" aria-hidden="true" />
              <span className="hidden @lg:inline">{t("previous")}</span>
            </LinkEl>
          ) : null}
        </li>
        {pageWindow(page, totalPages).map((p, i) =>
          p === "gap" ? (
            <li key={`gap-${i}`} aria-hidden="true" className={cn(item, "hidden text-charcoal-muted @xs:inline-flex")}>
              <span>{"…"}</span>
            </li>
          ) : (
            <li key={p} className={p === page ? undefined : "hidden @xs:list-item"}>
              <LinkEl
                href={hrefFor(p)}
                aria-current={p === page ? "page" : undefined}
                className={cn(item, p === page ? "bg-forest text-ivory" : "text-forest hover:bg-ivory-deep")}
              >
                {p}
              </LinkEl>
            </li>
          ),
        )}
        <li>
          {page < totalPages ? (
            <LinkEl href={hrefFor(page + 1)} aria-label={t("goToNextPage")} className={cn(item, "text-forest hover:bg-ivory-deep @lg:pl-3")}>
              <span className="hidden @lg:inline">{t("next")}</span>
              <ChevronRightIcon className="size-5" aria-hidden="true" />
            </LinkEl>
          ) : null}
        </li>
      </ul>
    </nav>
  );
}
