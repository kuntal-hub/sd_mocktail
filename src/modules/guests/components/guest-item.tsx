"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { StatusPill, type StatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/core/dates";
import type { GuestStatus } from "@/core/guests";
import { localPhone } from "@/core/validation";
import { useListAction } from "@/modules/menus/components/saved-menus";
import { checkInGuestAction, removeGuestAction, shareGuestLinkAction, writeDownReplyAction } from "../actions";
import type { GuestRow } from "../queries";
import { replyForm, type ReplyFormValues } from "../schema";
import { CopyLink } from "./copy-link";
import { GuestForm } from "./guest-form";
import { ReplyFields } from "./reply-fields";

const TONES: Record<GuestStatus, StatusTone> = { not_shared: "neutral", link_shared: "info", opened: "pending", responded: "success" };

interface Props {
  eventId: string;
  eventName: string;
  guest: GuestRow;
  canEdit: boolean;
  today: boolean;
  groups: string[];
}

/** One guest or family: who, what they said, and what can be done about it. */
export function GuestItem({ eventId, eventName, guest, canEdit, today, groups }: Props) {
  const t = useTranslations("guests");
  const locale = useLocale() as "en" | "bn";
  const run = useListAction();
  const { reply } = guest;
  const facts = [guest.group, localPhone(guest.phone), guest.invited ? t("row.invited", { count: guest.invited }) : ""].filter(Boolean);
  const answer = reply && [
    reply.attending ? t("row.coming", { count: reply.count }) : t("row.notComing"),
    ...(reply.attending && reply.food !== "any" ? [t(`reply.foods.${reply.food}`)] : []),
    formatDate(new Date(reply.at), locale),
    ...(reply.by === "host" ? [t("row.byHost")] : guest.fromInvitation ? [t("row.fromInvitation")] : []),
  ];
  return (
    <li className="grid gap-x-6 gap-y-3 py-4 xl:grid-cols-[1fr_auto] xl:items-start">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="font-medium wrap-anywhere text-forest">{guest.name}</h3>
        {facts.length > 0 ? <p className="text-small wrap-anywhere text-charcoal-muted">{facts.join(" · ")}</p> : null}
        {answer ? <p>{answer.join(" · ")}</p> : <StatusPill tone={TONES[guest.status]}>{t(`status.${guest.status}`)}</StatusPill>}
        {reply?.message ? <p className="max-w-measure wrap-anywhere whitespace-pre-line text-charcoal-muted">{reply.message}</p> : null}
      </div>
      {canEdit ? (
        <div className="-ml-2.5 flex flex-wrap items-center gap-y-1 xl:ml-0 xl:justify-end">
          {today ? <CheckIn eventId={eventId} guest={guest} /> : null}
          <SendLink eventId={eventId} eventName={eventName} guest={guest} />
          <WriteDown eventId={eventId} guest={guest} />
          <EditGuest eventId={eventId} guest={guest} groups={groups} />
          <ConfirmDialog
            title={t("removeTitle", { name: guest.name })}
            description={t("removeBody")}
            confirmLabel={t("remove")}
            destructive
            trigger={
              <Button variant="quiet" size="sm" className="px-2.5 text-danger" aria-label={`${t("remove")}: ${guest.name}`}>
                {t("remove")}
              </Button>
            }
            onConfirm={() => run(removeGuestAction({ eventId, id: guest.id }), t("saved"))}
          />
        </div>
      ) : guest.checkedInCount !== null ? (
        <p className="text-small">{t("row.arrived", { count: guest.checkedInCount })}</p>
      ) : null}
    </li>
  );
}

function SendLink({ eventId, eventName, guest }: { eventId: string; eventName: string; guest: GuestRow }) {
  const t = useTranslations("guests.link");
  const text = useErrorText();
  const [open, setOpen] = React.useState(false);
  const [url, setUrl] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, start] = React.useTransition();
  const ask = () =>
    start(async () => {
      const result = await shareGuestLinkAction({ eventId, id: guest.id }).catch(() => null);
      setUrl(result?.ok ? result.data.url : null);
      setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
      setOpen(true);
    });
  return (
    <>
      <Button variant="quiet" size="sm" className="px-2.5" loading={busy} onClick={ask} aria-label={`${t("send")}: ${guest.name}`}>
        {t("send")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="wrap-anywhere">{t("title", { name: guest.name })}</DialogTitle>
            <DialogDescription>{t("help")}</DialogDescription>
          </DialogHeader>
          <FormMessage>{error}</FormMessage>
          {url ? <CopyLink url={url} label={t("field")} copied={t("copied", { name: guest.name })} message={t("message", { name: guest.name, event: eventName, url })} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function EditGuest({ eventId, guest, groups }: { eventId: string; guest: GuestRow; groups: string[] }) {
  const t = useTranslations("guests");
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="quiet" size="sm" className="px-2.5" aria-label={`${t("edit")}: ${guest.name}`}>
          {t("edit")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{t("editTitle", { name: guest.name })}</DialogTitle>
          <DialogDescription className="sr-only">{t("form.nameHelp")}</DialogDescription>
        </DialogHeader>
        <GuestForm eventId={eventId} guest={guest} groups={groups} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** For an answer that came by phone. */
function WriteDown({ eventId, guest }: { eventId: string; guest: GuestRow }) {
  const t = useTranslations("guests.reply");
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="quiet" size="sm" className="px-2.5" aria-label={`${t("write")}: ${guest.name}`}>
          {t("write")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{t("title", { name: guest.name })}</DialogTitle>
          <DialogDescription className="sr-only">{t("write")}</DialogDescription>
        </DialogHeader>
        <WriteDownForm eventId={eventId} guest={guest} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function WriteDownForm({ eventId, guest, onDone }: { eventId: string; guest: GuestRow; onDone: () => void }) {
  const t = useTranslations("guests.reply");
  const all = useTranslations("guests");
  const run = useListAction();
  const { reply } = guest;
  const ref = { eventId, id: guest.id };
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: replyForm,
    defaultValues: {
      attending: (reply ? (reply.attending ? "yes" : "no") : "") as ReplyFormValues["attending"],
      count: String((reply?.attending ? reply.count : guest.invited) ?? ""),
      food: reply?.food ?? "any",
      message: reply?.message ?? "",
    },
    action: (values) => writeDownReplyAction(ref, values),
    onSuccess: onDone,
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <ReplyFields form={form} errorFor={errorFor} labels={{ attending: t("attending"), yes: t("yes"), no: t("no"), count: t("count"), food: t("food"), message: t("message") }} />
      <FormMessage>{formError}</FormMessage>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {all("save")}
        </Button>
        {reply ? (
          <Button variant="quiet" className="text-danger" onClick={() => void run(writeDownReplyAction(ref, null), all("saved")).then(onDone, () => undefined)}>
            {t("clear")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function CheckIn({ eventId, guest }: { eventId: string; guest: GuestRow }) {
  const t = useTranslations("guests");
  const run = useListAction();
  const [busy, setBusy] = React.useState(false);
  const [count, setCount] = React.useState(String((guest.reply?.attending ? guest.reply.count : guest.invited) ?? 1));
  const save = async (value: number | null) => {
    setBusy(true);
    await run(checkInGuestAction({ eventId, id: guest.id }, value), t("saved")).catch(() => undefined);
    setBusy(false);
  };
  if (guest.checkedInCount !== null) {
    return (
      <span className="flex items-center gap-1 px-2.5">
        <StatusPill tone="success">{t("row.arrived", { count: guest.checkedInCount })}</StatusPill>
        <Button variant="quiet" size="sm" className="px-2.5" loading={busy} onClick={() => save(null)} aria-label={`${t("checkIn.undo")}: ${guest.name}`}>
          {t("checkIn.undo")}
        </Button>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2 px-2.5">
      <Input
        inputMode="numeric"
        value={count}
        onChange={(e) => setCount(e.target.value.replace(/\D/g, "").slice(0, 3))}
        aria-label={t("checkIn.of", { name: guest.name })}
        className="w-16"
      />
      <Button size="sm" loading={busy} disabled={!Number(count)} onClick={() => save(Number(count))} aria-label={`${t("checkIn.label")}: ${guest.name}`}>
        {t("checkIn.label")}
      </Button>
    </span>
  );
}
