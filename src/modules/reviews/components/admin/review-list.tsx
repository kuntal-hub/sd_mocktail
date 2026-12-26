"use client";

import Link from "next/link";
import * as React from "react";
import { ActionButton } from "@/components/admin/action-button";
import { useQuickAction } from "@/components/admin/fields";
import { ReasonDialog } from "@/components/ui/alert-dialog";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/core/dates";
import { hidingNeedsReason } from "@/core/reviews";
import { useListAction } from "@/modules/menus/components/saved-menus";
import { replyToReviewAction, setReviewFeaturedAction, setReviewShownAction } from "../../actions";
import type { ReviewRow } from "../../queries";

const STATUS = {
  pending: { tone: "pending", label: "Waiting for you" },
  approved: { tone: "success", label: "Shown" },
  hidden: { tone: "neutral", label: "Hidden" },
} as const;

/** Reviews and testimonials. A customer's words and stars are shown as they are; there is no way to change them (REV-02). */
export function ReviewList({ items }: { items: ReviewRow[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {items.map((r) => (
        <li key={r.id} className="rounded-panel border border-line bg-white p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto font-medium wrap-anywhere">{r.name}</h2>
            {r.featured ? <StatusPill tone="info">On the home page</StatusPill> : null}
            <StatusPill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</StatusPill>
          </div>
          <p className="mt-1 text-small text-charcoal-muted">
            {r.external ? "Told to you directly" : "Customer review"}
            {r.date ? `, ${formatDate(r.date, "en")}` : ""}
            {r.booking ? (
              <>
                {", "}
                <Link href={`/admin/bookings/${r.booking.id}`} className="text-forest underline underline-offset-4">
                  {r.booking.number}
                </Link>
              </>
            ) : null}
          </p>
          {r.overall !== null ? <p className="mt-3 font-medium text-forest">{[`${r.overall} out of 5`, ...r.services.map((s) => `${s.name}: ${s.rating}`)].join(" · ")}</p> : null}
          <p lang={r.locale} className="mt-3 max-w-measure whitespace-pre-line wrap-anywhere">
            {r.text}
          </p>
          {r.photos.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-3">
              {r.photos.map((src, i) => (
                <li key={src}>
                  <a href={src} target="_blank" rel="noreferrer" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private until approved, from our own address */}
                    <img src={src} alt={`From ${r.name}, number ${i + 1}`} loading="lazy" className="size-24 rounded-crisp bg-ivory-deep object-cover" />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          {r.hiddenReason ? <p className="mt-3 text-charcoal-muted">Hidden because: {r.hiddenReason}</p> : null}
          {r.reply ? (
            <div className="mt-3 border-l-2 border-gold pl-4">
              <p className="text-small font-medium">Your reply</p>
              <p className="whitespace-pre-line wrap-anywhere">{r.reply}</p>
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-3">
            <ShowOrHide review={r} />
            {r.status === "approved" ? (
              <ActionButton variant="secondary" size="sm" action={() => setReviewFeaturedAction({ id: r.id, featured: !r.featured, version: r.version })}>
                {r.featured ? "Take off the home page" : "Show on the home page"}
              </ActionButton>
            ) : null}
            {r.external ? (
              <Button asChild variant="quiet" size="sm">
                <Link href={`/admin/reviews/${r.id}`}>Edit</Link>
              </Button>
            ) : (
              <Reply review={r} />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function ShowOrHide({ review: r }: { review: ReviewRow }) {
  const run = useListAction();
  const change = (show: boolean, reason = "") => setReviewShownAction({ id: r.id, show, reason, version: r.version });
  const hide = hidingNeedsReason(r.overall) ? (
    <ReasonDialog
      title="Hide this review?"
      description="It has few stars, so write down why it should not be shown. The reason stays in the change log. You can also show it and reply."
      reasonLabel="Reason"
      confirmLabel="Hide review"
      trigger={
        <Button variant="secondary" size="sm">
          Hide
        </Button>
      }
      onConfirm={(reason) => run(change(false, reason), "The review is hidden.")}
    />
  ) : (
    <ActionButton variant="secondary" size="sm" action={() => change(false)}>
      Hide
    </ActionButton>
  );
  return (
    <>
      {r.status !== "approved" ? (
        <ActionButton size="sm" variant={r.status === "pending" ? "primary" : "secondary"} action={() => change(true)}>
          Show on the website
        </ActionButton>
      ) : null}
      {r.status !== "hidden" ? hide : null}
    </>
  );
}

/** A public answer below the review. An empty one takes it away again. */
function Reply({ review: r }: { review: ReviewRow }) {
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState(r.reply);
  const { run, busy } = useQuickAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="quiet" size="sm" aria-label={`${r.reply ? "Change your reply" : "Reply"} to ${r.name}`}>
          {r.reply ? "Change your reply" : "Reply"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Your reply to {r.name}</DialogTitle>
          <DialogDescription>Everyone who reads the review reads it too. Leave it empty to take your reply away.</DialogDescription>
        </DialogHeader>
        <Field label="Reply">
          <Textarea rows={5} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <Button
          className="justify-self-start"
          loading={busy}
          onClick={() =>
            run(async () => {
              const result = await replyToReviewAction({ id: r.id, text, version: r.version });
              if (result.ok) setOpen(false);
              return result;
            }, "Reply saved.")
          }
        >
          Save reply
        </Button>
      </DialogContent>
    </Dialog>
  );
}
