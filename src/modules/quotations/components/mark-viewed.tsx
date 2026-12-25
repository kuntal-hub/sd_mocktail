"use client";

import * as React from "react";
import { quotationViewedAction } from "../actions";

/** Tells the server once that the customer really has the page open; never on a prefetch (D-048). */
export function MarkViewed({ revisionId }: { revisionId: string }) {
  React.useEffect(() => {
    void quotationViewedAction(revisionId).catch(() => undefined);
  }, [revisionId]);
  return null;
}
