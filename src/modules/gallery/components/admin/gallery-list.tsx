"use client";

import { ArrowDownIcon, ArrowUpIcon, FilmIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { ActionButton } from "@/components/admin/action-button";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import type { Result } from "@/core/result";
import {
  archiveGalleryItemsAction,
  moveGalleryItemAction,
  publishGalleryItemsAction,
  tagGalleryItemsAction,
  unpublishGalleryItemsAction,
} from "../../actions";
import { BUDGET_LABELS, BUDGET_RANGES, GUEST_LABELS, GUEST_RANGES } from "../../constants";
import type { GalleryRow } from "../../queries";
import { Choice } from "./choice";

export interface TagOptions {
  eventTypes: { value: string; label: string }[];
  categories: { value: string; label: string }[];
  themes: { value: string; label: string }[];
}

/** The gallery with ticks: tag, publish, unpublish or remove many items at once (GAL-03). */
export function GalleryList({ items, options }: { items: GalleryRow[]; options: TagOptions }) {
  const text = useErrorText();
  const router = useRouter();
  const [picked, setPicked] = React.useState<ReadonlySet<string>>(new Set());
  const ids = items.map((i) => i.id).filter((id) => picked.has(id));
  const all = ids.length === items.length;
  const nameOf = (list: TagOptions["categories"], id: string | null) => list.find((o) => o.value === id)?.label;

  /** Runs a change on the ticked items; the ticks stay when the server refuses. */
  async function run(action: () => Promise<Result<number>>, done: (n: number) => string) {
    const result = await action().catch(() => null);
    if (!result?.ok) {
      const message = text(result ? result.error : { messageKey: "errors.offline" });
      toast.error(message);
      throw new Error(message);
    }
    toast.success(done(result.data));
    setPicked(new Set());
    router.refresh();
  }
  const count = (n: number) => (n === 1 ? "1 item" : `${n} items`);

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-line bg-ivory py-3">
        <span className="flex min-h-11 items-center gap-3">
          <Checkbox id="pick-all" checked={all} onCheckedChange={(on) => setPicked(on === true ? new Set(items.map((i) => i.id)) : new Set())} />
          <label htmlFor="pick-all">{ids.length > 0 ? `${count(ids.length)} chosen` : "Choose all on this page"}</label>
        </span>
        {ids.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <TagDialog options={options} onSave={(tags) => run(() => tagGalleryItemsAction({ ids, ...tags }), (n) => `${count(n)} tagged`)} />
            <PublishDialog onPublish={() => run(() => publishGalleryItemsAction({ ids, consent: true, realEvent: true }), (n) => `${count(n)} published`)} />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void run(() => unpublishGalleryItemsAction({ ids }), (n) => `${count(n)} hidden from the website`).catch(() => undefined)}
            >
              Unpublish
            </Button>
            <ConfirmDialog
              title={`Remove ${count(ids.length)}?`}
              description="They leave the website and this list."
              confirmLabel="Remove"
              destructive
              trigger={
                <Button variant="quiet" size="sm">
                  Remove
                </Button>
              }
              onConfirm={() => run(() => archiveGalleryItemsAction({ ids }), (n) => `${count(n)} removed`)}
            />
          </div>
        ) : null}
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item, i) => (
          <li key={item.id} className="flex flex-col overflow-hidden rounded-panel border border-line bg-white">
            <div className="relative aspect-4/3 bg-ivory-deep">
              {item.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element -- our own copy, already in the right size
                <img src={item.thumb} alt="" loading="lazy" className="size-full object-cover" />
              ) : (
                <span className="flex size-full items-center justify-center text-charcoal-muted">
                  <FilmIcon className="size-10" aria-hidden="true" />
                </span>
              )}
              <span className="absolute top-2 left-2 flex size-11 items-center justify-center rounded-crisp bg-white">
                <Checkbox
                  aria-label={`Choose ${item.title}`}
                  checked={picked.has(item.id)}
                  onCheckedChange={(on) =>
                    setPicked((old) => {
                      const next = new Set(old);
                      if (on === true) next.add(item.id);
                      else next.delete(item.id);
                      return next;
                    })
                  }
                />
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-2 p-4">
              <Link href={`/admin/gallery/${item.id}`} className="inline-flex min-h-11 items-center font-medium wrap-anywhere text-forest underline underline-offset-4">
                {item.title}
              </Link>
              <p className="text-small text-charcoal-muted">
                {[nameOf(options.eventTypes, item.eventTypeId), ...item.categoryIds.map((c) => nameOf(options.categories, c)), nameOf(options.themes, item.themeId)]
                  .filter(Boolean)
                  .join(" · ") || "No tags yet"}
              </p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap gap-2">
                  <StatusPill tone={item.published ? "success" : "neutral"}>{item.published ? "Published" : "Unpublished"}</StatusPill>
                  {item.sample ? <StatusPill tone="info">Sample picture</StatusPill> : null}
                  {item.featured ? <StatusPill tone="info">On the home page</StatusPill> : null}
                </span>
                <span className="flex">
                  <ActionButton
                    variant="quiet"
                    size="icon"
                    aria-label={`Move ${item.title} earlier`}
                    disabled={i === 0}
                    action={() => moveGalleryItemAction({ id: item.id, to: "up" })}
                  >
                    <ArrowUpIcon />
                  </ActionButton>
                  <ActionButton
                    variant="quiet"
                    size="icon"
                    aria-label={`Move ${item.title} later`}
                    disabled={i === items.length - 1}
                    action={() => moveGalleryItemAction({ id: item.id, to: "down" })}
                  >
                    <ArrowDownIcon />
                  </ActionButton>
                </span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** GAL-04: both statements have to be ticked before the button works. */
function PublishDialog({ onPublish }: { onPublish: () => Promise<void> }) {
  const [open, setOpen] = React.useState(false);
  const [consent, setConsent] = React.useState(false);
  const [real, setReal] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const change = (next: boolean) => {
    setOpen(next);
    setConsent(false);
    setReal(false);
  };
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button size="sm">Publish</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Publish on the website?</DialogTitle>
          <DialogDescription>Everyone can see published photos. Please confirm both points.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <Statement id="consent" checked={consent} onChange={setConsent}>
            The people in these photos agreed that I may show them.
          </Statement>
          <Statement id="real" checked={real} onChange={setReal}>
            These photos are from real events done by my business.
          </Statement>
        </div>
        <DialogFooter>
          <Button
            disabled={!consent || !real}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await onPublish().then(
                () => change(false),
                () => undefined, // the message is shown by the caller; the dialog stays open
              );
              setBusy(false);
            }}
          >
            Publish now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Statement({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <span className="flex min-h-11 items-start gap-3">
      <Checkbox id={id} checked={checked} onCheckedChange={(on) => onChange(on === true)} className="mt-0.5" />
      <label htmlFor={id}>{children}</label>
    </span>
  );
}

const NO_TAGS = { eventTypeId: "", addCategoryId: "", themeId: "", budgetRange: "", guestRange: "", featured: "" };

function TagDialog({ options, onSave }: { options: TagOptions; onSave: (tags: typeof NO_TAGS) => Promise<void> }) {
  const [open, setOpen] = React.useState(false);
  const [tags, setTags] = React.useState(NO_TAGS);
  const [busy, setBusy] = React.useState(false);
  const set = (key: keyof typeof NO_TAGS) => (value: string) => setTags((old) => ({ ...old, [key]: value }));
  const keep = "Leave as it is";
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setTags(NO_TAGS);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          Tag
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tag the chosen items</DialogTitle>
          <DialogDescription>Only what you choose here changes.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Event type">
            <Choice value={tags.eventTypeId} onChange={set("eventTypeId")} empty={keep} options={options.eventTypes} />
          </Field>
          <Field label="Add a service">
            <Choice value={tags.addCategoryId} onChange={set("addCategoryId")} empty={keep} options={options.categories} />
          </Field>
          <Field label="Theme">
            <Choice value={tags.themeId} onChange={set("themeId")} empty={keep} options={options.themes} />
          </Field>
          <Field label="Budget">
            <Choice value={tags.budgetRange} onChange={set("budgetRange")} empty={keep} options={BUDGET_RANGES.map((b) => ({ value: b, label: BUDGET_LABELS[b] }))} />
          </Field>
          <Field label="Guests">
            <Choice value={tags.guestRange} onChange={set("guestRange")} empty={keep} options={GUEST_RANGES.map((g) => ({ value: g, label: GUEST_LABELS[g] }))} />
          </Field>
          <Field label="On the home page">
            <Choice
              value={tags.featured}
              onChange={set("featured")}
              empty={keep}
              options={[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ]}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button
            loading={busy}
            disabled={Object.values(tags).every((v) => v === "")}
            onClick={async () => {
              setBusy(true);
              await onSave(tags).then(
                () => setOpen(false),
                () => undefined,
              );
              setBusy(false);
            }}
          >
            Save tags
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
