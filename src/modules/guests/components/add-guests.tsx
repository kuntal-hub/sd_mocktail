"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { type GuestImport, readGuestList, readGuestTable } from "@/core/guests";
import { localPhone } from "@/core/validation";
import { CsvError, parseCsv, toCsv } from "@/lib/csv";
import { importGuestsAction } from "../actions";
import type { GuestRow } from "../queries";
import { GuestForm } from "./guest-form";

const MAX_FILE = 1024 * 1024;
const PROBLEMS_SHOWN = 8;
const NAMES_SHOWN = 10;

/** One name, a pasted list or a file. A list is shown as it was understood before anything is saved. */
export function AddGuests({ eventId, groups }: { eventId: string; groups: string[] }) {
  const t = useTranslations("guests");
  return (
    <div className="flex flex-wrap gap-3">
      <Dialog>
        <DialogTrigger asChild>
          <Button>{t("add")}</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("addTitle")}</DialogTitle>
            <DialogDescription className="sr-only">{t("form.nameHelp")}</DialogDescription>
          </DialogHeader>
          <GuestForm eventId={eventId} groups={groups} />
        </DialogContent>
      </Dialog>
      <PasteList eventId={eventId} />
      <ChooseFile eventId={eventId} />
    </div>
  );
}

function PasteList({ eventId }: { eventId: string }) {
  const t = useTranslations("guests");
  const [list, setList] = React.useState("");
  const [found, setFound] = React.useState<GuestImport | null>(null);
  return (
    <Dialog
      onOpenChange={() => {
        setFound(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="secondary">{t("paste.open")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("paste.title")}</DialogTitle>
          <DialogDescription>{t("paste.help")}</DialogDescription>
        </DialogHeader>
        <Field label={t("paste.label")}>
          <Textarea
            rows={7}
            value={list}
            placeholder={t("paste.example")}
            onChange={(e) => {
              setList(e.target.value);
              setFound(null);
            }}
          />
        </Field>
        {found ? (
          <Found eventId={eventId} found={found} onAdded={() => setList("")} />
        ) : (
          <Button className="justify-self-start" disabled={!list.trim()} onClick={() => setFound(readGuestList(list))}>
            {t("paste.check")}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ChooseFile({ eventId }: { eventId: string }) {
  const t = useTranslations("guests");
  const picker = React.useRef<HTMLInputElement>(null);
  const [open, setOpen] = React.useState(false);
  const [found, setFound] = React.useState<GuestImport | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setFound(null);
    setError(null);
    setOpen(true);
    if (file.size > MAX_FILE) return setError(t("file.tooBig"));
    try {
      const table = readGuestTable(parseCsv(await file.text()));
      if (table) setFound(table);
      else setError(t("file.noName"));
    } catch (problem) {
      setError(t("file.unreadable", { line: problem instanceof CsvError ? problem.line : 1 }));
    }
  };

  return (
    <>
      <input
        ref={picker}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        aria-label={t("file.open")}
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = ""; // the same file can be chosen again after it was corrected
        }}
      />
      <Button variant="secondary" onClick={() => picker.current?.click()}>
        {t("file.open")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("file.open")}</DialogTitle>
            <DialogDescription>{t("file.help")}</DialogDescription>
          </DialogHeader>
          <FormMessage>{error}</FormMessage>
          {found ? <Found eventId={eventId} found={found} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** What was understood, what was not, and the button that saves it. */
function Found({ eventId, found, onAdded }: { eventId: string; found: GuestImport; onAdded?: () => void }) {
  const t = useTranslations("guests.found");
  const text = useErrorText();
  const [done, setDone] = React.useState<{ added: number; skipped: number } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, start] = React.useTransition();
  if (done) {
    const words = [t("added", { added: done.added }), done.skipped > 0 ? t("skipped", { count: done.skipped }) : ""];
    return <FormMessage tone="success">{words.filter(Boolean).join(" ")}</FormMessage>;
  }
  const { guests, problems } = found;
  const add = () =>
    start(async () => {
      setError(null);
      const result = await importGuestsAction({ eventId, guests }).catch(() => null);
      if (result?.ok) {
        setDone(result.data);
        onAdded?.();
      } else setError(text(result ? result.error : { messageKey: "errors.offline" }));
    });
  return (
    <div className="flex min-w-0 flex-col items-start gap-3">
      <p role="status" className="font-medium">
        {t("count", { count: guests.length })}
      </p>
      {guests.length > 0 ? (
        <ul className="w-full divide-y divide-line border-y border-line">
          {guests.slice(0, NAMES_SHOWN).map((g, i) => (
            <li key={i} className="py-2 wrap-anywhere">
              {[g.name, localPhone(g.phone), g.group, g.invited].filter(Boolean).join(", ")}
            </li>
          ))}
          {guests.length > NAMES_SHOWN ? <li className="py-2 text-charcoal-muted">{t("moreNames", { count: guests.length - NAMES_SHOWN })}</li> : null}
        </ul>
      ) : null}
      {problems.length > 0 ? (
        <ul className="text-small text-danger">
          {problems.slice(0, PROBLEMS_SHOWN).map((p) => (
            <li key={p.line}>{t(`problem.${p.problem}`, { line: p.line })}</li>
          ))}
          {problems.length > PROBLEMS_SHOWN ? <li>{t("more", { count: problems.length - PROBLEMS_SHOWN })}</li> : null}
        </ul>
      ) : null}
      <FormMessage>{error}</FormMessage>
      {guests.length > 0 ? (
        <Button loading={busy} onClick={add}>
          {t("add", { count: guests.length })}
        </Button>
      ) : null}
    </div>
  );
}

/** The list as a CSV file. It can be changed in a spreadsheet and read in again. */
export function SaveGuestFile({ guests }: { guests: GuestRow[] }) {
  const t = useTranslations("guests");
  const c = useTranslations("guests.file.columns");
  const save = () => {
    const csv = toCsv<GuestRow>(
      [
        { header: c("name"), value: (g) => g.name },
        { header: c("phone"), value: (g) => g.phone },
        { header: c("group"), value: (g) => g.group },
        { header: c("people"), value: (g) => g.invited },
        { header: c("answer"), value: (g) => (g.reply ? t(g.reply.attending ? "reply.yes" : "reply.no") : "") },
        { header: c("coming"), value: (g) => (g.reply?.attending ? g.reply.count : null) },
        { header: c("food"), value: (g) => (g.reply?.attending ? t(`reply.foods.${g.reply.food}`) : "") },
        { header: c("message"), value: (g) => g.reply?.message },
      ],
      guests,
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${t("file.name")}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Button variant="quiet" size="sm" onClick={save}>
      {t("file.save")}
    </Button>
  );
}
