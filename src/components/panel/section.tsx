import type * as React from "react";

/** One titled part of a settings page: the explanation beside the controls on wide screens. */
export function PanelSection({
  title,
  description,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 border-t border-line py-8 first-of-type:border-t-0 first-of-type:pt-0 lg:grid-cols-[1fr_2fr] lg:gap-10">
      <div className="flex max-w-measure flex-col gap-1">
        <h2 className="font-display text-h4 text-forest">{title}</h2>
        {description ? <p className="text-charcoal-muted">{description}</p> : null}
      </div>
      <div className="min-w-0 max-w-xl">{children}</div>
    </section>
  );
}
