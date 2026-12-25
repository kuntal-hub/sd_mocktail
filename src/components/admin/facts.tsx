import type * as React from "react";

/** Names and values of one record, for reading. */
export function Facts({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="divide-y divide-line rounded-panel border border-line bg-white">
      {items.map(({ label, value }) => (
        <div key={label} className="grid gap-x-4 gap-y-0.5 px-4 py-3 sm:grid-cols-[10rem_1fr]">
          <dt className="text-charcoal-muted">{label}</dt>
          <dd className="min-w-0 wrap-anywhere whitespace-pre-line">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
