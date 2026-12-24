"use client";

import * as React from "react";
import type { Result } from "@/core/result";

/**
 * Sends the newest version of a record this form knows of (IMP-15). After a save, "Saved" shows a
 * moment before the refreshed page brings the new version; saving again in that moment used to be
 * refused as if someone else had changed the record. A save raises the version by exactly one, so
 * the form can count its own. A change by anyone else after that still gives a conflict.
 */
export function useVersionedSave(pageVersion: number) {
  const [ownVersion, setOwnVersion] = React.useState(pageVersion);
  const version = Math.max(ownVersion, pageVersion);
  return async <T>(send: (version: number) => Promise<Result<T>>): Promise<Result<T>> => {
    const result = await send(version);
    if (result?.ok) setOwnVersion(version + 1); // no result at all means the action redirected
    return result;
  };
}
