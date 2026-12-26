"use client";

import * as React from "react";
import { openEnquiryAction } from "../../actions";

/**
 * Tells the server that the owner has really opened a new enquiry (WF-T02). It runs in the browser, so
 * a page that is only prefetched never counts as read.
 */
export function OpenMarker({ enquiryId }: { enquiryId: string }) {
  React.useEffect(() => {
    // If it fails (offline), the enquiry simply stays new and the next visit tries again.
    void openEnquiryAction(enquiryId).catch(() => null);
  }, [enquiryId]);
  return null;
}
