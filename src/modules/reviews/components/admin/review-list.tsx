"use client";

import Link from "next/link";
import { ActionButton } from "@/components/admin/action-button";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/core/dates";
import { setReviewFeaturedAction, setTestimonialShownAction } from "../../actions";
import type { ReviewRow } from "../../queries";

export function ReviewList({ items }: { items: ReviewRow[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {items.map((r) => (
        <li key={r.id} className="rounded-panel border border-line bg-white p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto font-medium wrap-anywhere">{r.name}</h2>
            {r.featured ? <StatusPill tone="info">On the home page</StatusPill> : null}
            <StatusPill tone={r.shown ? "success" : "neutral"}>{r.shown ? "Shown" : "Hidden"}</StatusPill>
          </div>
          <p className="mt-1 text-small text-charcoal-muted">
            {r.external ? "Told to you directly" : "Customer review"}
            {r.date ? `, ${formatDate(r.date, "en")}` : ""}
          </p>
          <p className="mt-3 max-w-measure whitespace-pre-line wrap-anywhere">{r.text}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <ActionButton variant="secondary" size="sm" action={() => setReviewFeaturedAction({ id: r.id, featured: !r.featured, version: r.version })}>
              {r.featured ? "Take off the home page" : "Show on the home page"}
            </ActionButton>
            {r.external ? (
              <>
                <ActionButton variant="secondary" size="sm" action={() => setTestimonialShownAction({ id: r.id, show: !r.shown, version: r.version })}>
                  {r.shown ? "Hide" : "Show"}
                </ActionButton>
                <Button asChild variant="quiet" size="sm">
                  <Link href={`/admin/reviews/${r.id}`}>Edit</Link>
                </Button>
              </>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
