import type * as React from "react";
import { cn } from "@/lib/utils";

/** Page title, one line of context and the page's main actions (panels). One h1 per page; `level` lowers it inside demos or nested views. */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
  level = 1,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: React.ReactNode;
  level?: 1 | 2 | 3;
  className?: string;
}) {
  const Heading = `h${level}` as const;
  return (
    <header className={cn("flex flex-col gap-3 pb-6", className)}>
      {breadcrumbs}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <Heading className="font-display text-h2 text-forest">{title}</Heading>
          {description ? <p className="max-w-measure text-charcoal-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-3">{actions}</div> : null}
      </div>
    </header>
  );
}
