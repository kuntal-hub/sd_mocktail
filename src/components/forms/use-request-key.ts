"use client";

import * as React from "react";
import { newRequestKey } from "@/core/money-form";
import type { Result } from "@/core/result";

/**
 * Sends the same key until the server has saved the form, then a new one for the next record. If the
 * answer to a save was lost on the way, sending again gives back the first record, not a second one.
 */
export function useRequestKey() {
  const key = React.useRef<string | null>(null);
  return async <T>(send: (key: string) => Promise<Result<T>>): Promise<Result<T>> => {
    key.current ??= newRequestKey();
    const result = await send(key.current);
    if (result?.ok) key.current = null;
    return result;
  };
}
