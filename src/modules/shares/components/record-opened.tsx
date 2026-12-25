"use client";

import * as React from "react";
import { recordOpenedAction } from "../actions";

/** Reports one real look at a shared page: once in each tab, and only while the page can be seen. */
export function RecordOpened({ token }: { token: string }) {
  React.useEffect(() => {
    const key = `share-opened:${token.slice(0, 12)}`;
    const report = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", report);
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch {
        // Storage is switched off; one visit may then count twice after a reload.
      }
      void recordOpenedAction(token).catch(() => null);
    };
    document.addEventListener("visibilitychange", report);
    report();
    return () => document.removeEventListener("visibilitychange", report);
  }, [token]);
  return null;
}
