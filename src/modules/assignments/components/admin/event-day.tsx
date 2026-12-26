"use client";

import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { TimePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Textarea } from "@/components/ui/textarea";
import { Timeline } from "@/components/ui/timeline";
import { formatDateTime } from "@/core/dates";
import { MEDIA_PURPOSES } from "@/core/media";
import type { ResultError } from "@/core/result";
import { MAX_PHOTO_PICK_BYTES } from "@/core/vendor-work";
import { shrinkPhoto } from "@/modules/media/components/shrink-photo";
import { uploadFile } from "@/modules/media/components/upload-file";
import { correctUpdateAction, reportDayAction } from "../../actions";
import type { TrackerStep } from "../../constants";
import type { DayUpdate, EventDay as EventDayData } from "../../tracker-queries";

/** What the customer follows on the day: reports of the vendors and of the owner, with corrections. */
export function EventDay({ bookingId, day }: { bookingId: string; day: EventDayData }) {
  return (
    <div className="flex flex-col gap-6">
      {day.updates.length > 0 ? (
        <Timeline
          entries={day.updates.map((u) => ({
            id: u.id,
            title: u.replaced ? <s className="text-charcoal-muted">{u.what}</s> : u.what,
            state: u.replaced ? ("upcoming" as const) : ("done" as const),
            time: `${formatDateTime(new Date(u.at), "en")}, ${u.who}`,
            detail: <Detail update={u} canCorrect={day.canReport} />,
          }))}
        />
      ) : (
        <p className="text-charcoal-muted">Nothing reported yet.</p>
      )}
      {day.canReport ? <Report bookingId={bookingId} open={day.open} /> : null}
    </div>
  );
}

function Detail({ update: u, canCorrect }: { update: DayUpdate; canCorrect: boolean }) {
  return (
    <span className="flex flex-col items-start gap-2">
      {u.replaced ? <span>{`${u.replaced.how === "taken back" ? "Taken back" : "Time corrected"}: ${u.replaced.reason}`}</span> : null}
      {u.correction && !u.replaced ? <span>{`Corrected by you: ${u.correction}`}</span> : null}
      {u.note ? <span className="whitespace-pre-line wrap-anywhere">{u.note}</span> : null}
      {u.photo && !u.replaced ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, from our own address
        <img src={u.photo} alt={`${u.what}, from ${u.who}`} loading="lazy" className="aspect-4/3 w-full max-w-60 rounded-panel bg-ivory-deep object-cover" />
      ) : null}
      {canCorrect && !u.replaced ? <Correct update={u} /> : null}
    </span>
  );
}

const OFFLINE = { messageKey: "errors.offline" };
const HOW = [
  { value: "undo", label: "It did not happen" },
  { value: "time", label: "The time is wrong" },
] as const;

function Correct({ update }: { update: DayUpdate }) {
  const text = useErrorText();
  const [open, setOpen] = React.useState(false);
  const [how, setHow] = React.useState<"undo" | "time">("undo");
  const [time, setTime] = React.useState(update.time);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<Pick<ResultError, "messageKey" | "values" | "fieldErrors"> | null>(null);
  const [busy, setBusy] = React.useState(false);
  const wrong = (field: string) => (error?.fieldErrors?.[field] ? text({ messageKey: error.fieldErrors[field] }) : undefined);

  async function save() {
    setBusy(true);
    const result = await correctUpdateAction({ id: update.id, how, time, reason }).catch(() => null);
    setBusy(false);
    if (result?.ok) return setOpen(false);
    setError(result ? result.error : OFFLINE);
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="quiet" size="sm" className="-ml-3" aria-label={`Correct: ${update.what}, ${update.who}`}>
          Correct
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Correct “{update.what}”</DialogTitle>
          <DialogDescription>The customer sees the corrected state. The first report and your reason stay here and in the change log.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <Field label="What is wrong?">
            <ChoiceSelect value={how} onValueChange={setHow} options={[...HOW]} />
          </Field>
          {how === "time" ? (
            <Field label="Right time" error={wrong("time")}>
              <TimePicker value={time} onValueChange={(v) => setTime(v ?? "")} />
            </Field>
          ) : null}
          <Field label="Reason" error={wrong("reason")}>
            <Textarea rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <FormMessage>{error && !error.fieldErrors ? text(error) : null}</FormMessage>
          <Button className="self-start" loading={busy} onClick={save}>
            Save correction
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Report({ bookingId, open }: { bookingId: string; open: EventDayData["open"] }) {
  const text = useErrorText();
  const [step, setStep] = React.useState<TrackerStep>("progress_note");
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const chosen = open.some((o) => o.value === step) ? step : "progress_note";

  async function send(photoAssetId: string): Promise<string | null> {
    const result = await reportDayAction({ bookingId, step: chosen, note, photoAssetId }).catch(() => null);
    if (!result?.ok) return text(result ? { messageKey: result.error.fieldErrors?.note ?? result.error.messageKey, values: result.error.values } : { messageKey: "errors.offline" });
    setNote("");
    setStep("progress_note");
    setSent(true);
    return null;
  }
  return (
    <form
      noValidate
      className="flex max-w-xl flex-col gap-5 border-t border-line pt-6"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setSent(false);
        setError(await send(""));
        setBusy(false);
      }}
    >
      {sent ? <FormMessage tone="success">Added.</FormMessage> : null}
      <Field label="What happened?">
        <ChoiceSelect value={chosen} onValueChange={setStep} options={[{ value: "progress_note", label: "Only a note or a photo" }, ...open]} />
      </Field>
      <Field label="Note" optional={chosen !== "progress_note"} help="Only for you. The customer sees the step and its time.">
        <Textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormMessage>{error}</FormMessage>
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        Add to the day
      </Button>
      <Field label="Photo for the customer" optional help="Choosing a photo adds it at once, with the step and note above. The customer sees the photo.">
        <FileUpload
          accept={[...MEDIA_PURPOSES.event_photo.types]}
          typesLabel="JPG, PNG or WebP"
          maxBytes={MAX_PHOTO_PICK_BYTES}
          upload={async (file, onProgress, signal) => {
            setSent(false);
            const photo = await shrinkPhoto(file);
            if (!photo) throw new Error("This photo cannot be opened. Save it as JPG and try again.");
            const assetId = await uploadFile("event_photo", photo, text, onProgress, signal);
            const problem = await send(assetId);
            if (problem) throw new Error(problem);
            return { key: assetId, name: file.name, size: photo.size };
          }}
          onUploaded={() => setError(null)}
        />
      </Field>
    </form>
  );
}
