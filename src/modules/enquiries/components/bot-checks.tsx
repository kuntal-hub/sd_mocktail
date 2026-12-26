"use client";

import * as React from "react";
import type { FieldValues, Path, PathValue, UseFormReturn } from "react-hook-form";

/** Starting values of the hidden checks (schema.ts, PUB-20). */
export const NO_CHECKS = { website: "", elapsedMs: 0, key: "" };
type Checks = typeof NO_CHECKS;

/** A fresh key per form: sending the same form twice gives the first answer again (IMP-15). */
function newKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Without https (a phone on the local network) only getRandomValues exists.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Notes when the form was opened, and stamps the checks just before it is sent. */
export function useBotChecks<T extends FieldValues & Checks>(form: UseFormReturn<T>, submit: (e?: React.BaseSyntheticEvent) => Promise<void>) {
  const opened = React.useRef<number | null>(null);
  const key = React.useRef<string | null>(null);
  React.useEffect(() => {
    opened.current = Date.now();
  }, []);
  const set = <K extends keyof Checks>(name: K, value: Checks[K]) => form.setValue(name as unknown as Path<T>, value as PathValue<T, Path<T>>);
  return {
    onSubmit: (e: React.BaseSyntheticEvent) => {
      key.current ??= newKey();
      set("key", key.current);
      set("elapsedMs", opened.current === null ? 0 : Date.now() - opened.current);
      void submit(e);
    },
    /** After a success: the next form is a new one. */
    startAgain: () => {
      key.current = null;
      opened.current = Date.now();
    },
  };
}

/** A field that people do not see or reach; programs that fill in every field do. */
export function HiddenField(props: React.ComponentProps<"input">) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
      <input type="text" tabIndex={-1} autoComplete="off" {...props} />
    </div>
  );
}
