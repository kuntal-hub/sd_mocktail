"use client";

import { PlusIcon, XIcon } from "lucide-react";
import * as React from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface SlabRow {
  key: string;
  min: string;
  max: string;
}

let counter = 0;
/** A key that no other range has; the rates of a range hang on it. */
const newKey = () => `r${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Every range starts right after the one above it, so the owner only types where it ends. */
export function withStarts(rows: readonly SlabRow[]): SlabRow[] {
  return rows.map((row, i) => {
    const before = i === 0 ? 0 : Number(rows[i - 1]!.max);
    return { ...row, min: i === 0 || before > 0 ? String(before + 1) : "" };
  });
}

/** Ranges of items or guests (§9.2). Gaps and overlaps cannot be typed; the server checks again. */
export function SlabEditor({
  legend,
  unit,
  value,
  onValueChange,
  errorAt,
}: {
  legend: string;
  /** "items", "guests" */
  unit: string;
  value: SlabRow[];
  onValueChange: (value: SlabRow[]) => void;
  errorAt: (index: number) => string | undefined;
}) {
  const id = React.useId();
  const list = React.useRef<HTMLOListElement>(null);
  const change = (rows: SlabRow[]) => onValueChange(withStarts(rows));
  const add = () => {
    change([...value, { key: newKey(), min: "", max: "" }]);
    // The range that was the last one now needs an end.
    setTimeout(() => list.current?.querySelector<HTMLInputElement>("li:nth-last-child(2) input")?.focus());
  };
  const remove = (index: number) => {
    const rows = value.filter((_, i) => i !== index);
    // The last range is always "and more".
    change(rows.map((r, i) => (i === rows.length - 1 ? { ...r, max: "" } : r)));
  };
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="font-medium">{legend}</legend>
      <ol ref={list} className="flex flex-col gap-2">
        {value.map((row, i) => {
          const last = i === value.length - 1;
          const error = errorAt(i);
          return (
            <li key={row.key}>
              <div className="flex min-h-11 items-center gap-2">
                {last ? (
                  <span className="w-64">
                    <span className="font-medium tabular-nums">{row.min || "…"}</span> and more {unit}
                  </span>
                ) : (
                  <label className="flex w-64 items-center gap-2">
                    <span className="w-14 shrink-0">
                      <span className="font-medium tabular-nums">{row.min || "…"}</span> to
                    </span>
                    <Input
                      inputMode="numeric"
                      className="w-24"
                      aria-label={`Range ${i + 1}: from ${row.min || "?"} up to how many ${unit}?`}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? `${id}-${i}` : undefined}
                      value={row.max}
                      onChange={(e) => change(value.map((r, j) => (j === i ? { ...r, max: e.target.value } : r)))}
                    />
                    <span>{unit}</span>
                  </label>
                )}
                <IconButton type="button" label={`Remove range ${i + 1}`} disabled={value.length === 1} onClick={() => remove(i)}>
                  <XIcon />
                </IconButton>
              </div>
              {error ? (
                <p id={`${id}-${i}`} role="alert" className="text-small font-medium text-danger">
                  {error}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
      <Button type="button" variant="secondary" size="sm" className="self-start" onClick={add}>
        <PlusIcon aria-hidden="true" />
        Add a range
      </Button>
    </fieldset>
  );
}
