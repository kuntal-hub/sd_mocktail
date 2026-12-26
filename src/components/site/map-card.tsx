"use client";

import { MapPinIcon } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";

/** Google's map, fetched only after a tap, so nobody is sent to Google by opening the page (PUB-11). */
export function MapCard({ query, title, show, note }: { query: string; title: string; show: string; note: string }) {
  const [open, setOpen] = React.useState(false);
  if (open) {
    return (
      <iframe
        title={title}
        src={`https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="h-80 w-full rounded-panel border border-line lg:h-96"
      />
    );
  }
  return (
    <div className="flex h-56 flex-col items-center justify-center gap-3 rounded-panel bg-ivory-deep p-6 text-center">
      <MapPinIcon className="size-8 text-forest" aria-hidden="true" />
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {show}
      </Button>
      <p className="text-small text-charcoal-muted">{note}</p>
    </div>
  );
}
