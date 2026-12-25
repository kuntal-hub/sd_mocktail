"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog, ReasonDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Textarea } from "@/components/ui/textarea";
import { MEDIA_PURPOSES } from "@/core/media";
import type { Result } from "@/core/result";
import { MAX_PHOTO_PICK_BYTES } from "@/core/vendor-work";
import { shrinkPhoto } from "@/modules/media/components/shrink-photo";
import { uploadFile } from "@/modules/media/components/upload-file";
import { answerRequestAction, moveWorkAction, reportProgressAction, submitQuoteAction } from "../actions";
import { stepsFor, type TrackerStep } from "../constants";
import type { MyWork } from "../queries";
import { QuoteForm } from "./quote-form";

/** Says what went wrong, and keeps the dialog open so that nothing typed is lost. */
function useAnswer() {
  const text = useErrorText();
  return async (action: () => Promise<Result<void>>, done: string) => {
    const result = await action().catch(() => null);
    if (!result?.ok) {
      const message = text(result ? result.error : { messageKey: "errors.offline" });
      toast.error(message);
      throw new Error(message);
    }
    toast.success(done);
  };
}

export function AnswerRequest({ work }: { work: MyWork }) {
  const t = useTranslations("assignment.request");
  const answer = useAnswer();
  const { id, version } = work;
  return (
    <div className="flex flex-wrap gap-3">
      <ConfirmDialog
        title={t("acceptTitle")}
        description={t("acceptBody")}
        confirmLabel={t("accept")}
        trigger={<Button>{t("accept")}</Button>}
        onConfirm={() => answer(() => answerRequestAction({ id, version, accept: true }), t("accepted"))}
      />
      <ReasonDialog
        title={t("rejectTitle")}
        description={t("rejectBody")}
        reasonLabel={t("reason")}
        confirmLabel={t("reject")}
        trigger={<Button variant="secondary">{t("reject")}</Button>}
        onConfirm={(reason) => answer(() => answerRequestAction({ id, version, accept: false, reason }), t("rejected"))}
      />
    </div>
  );
}

export function SendPrice({ work, today }: { work: MyWork; today: string }) {
  const t = useTranslations("assignment.price");
  const last = work.quotes[0] ?? null;
  // A price that waits for an answer can still be changed, but the form is not in the way.
  const [open, setOpen] = React.useState(last === null || last.status !== "submitted");
  return open ? (
    <QuoteForm key={work.version} id={work.id} version={work.version} last={last} today={today} action={submitQuoteAction} onDone={() => setOpen(false)} />
  ) : (
    <Button variant="secondary" className="self-start" onClick={() => setOpen(true)}>
      {t("change")}
    </Button>
  );
}

export function NextWorkStep({ work }: { work: MyWork }) {
  const t = useTranslations("assignment.next");
  const answer = useAnswer();
  if (!work.next) return null;
  const to = work.next;
  return (
    <ConfirmDialog
      title={t(`${to}.title`)}
      description={t(`${to}.body`)}
      confirmLabel={t(`${to}.button`)}
      trigger={<Button className="self-start">{t(`${to}.button`)}</Button>}
      onConfirm={() => answer(() => moveWorkAction({ id: work.id, version: work.version, to }), t(`${to}.done`))}
    />
  );
}

/** A step, a note or a photo while the work goes on (VEN-09). */
export function ReportProgress({ work }: { work: MyWork }) {
  const t = useTranslations("assignment.report");
  const steps = useTranslations("booking.steps");
  const text = useErrorText();
  const reported = new Set(work.updates.map((u) => u.step));
  const choices = stepsFor(work.serviceKeys).filter((s) => s === "progress_note" || (work.status === "in_progress" && s !== "vendor_arrived" && !reported.has(s)));
  const [step, setStep] = React.useState<TrackerStep>("progress_note");
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const chosen = choices.includes(step) ? step : "progress_note";

  async function send(photoAssetId: string): Promise<string | null> {
    const result = await reportProgressAction({ id: work.id, step: chosen, note, photoAssetId }).catch(() => null);
    if (!result?.ok) return text(result ? { messageKey: result.error.fieldErrors?.note ?? result.error.messageKey, values: result.error.values } : { messageKey: "errors.offline" });
    setNote("");
    setStep("progress_note");
    setSent(true);
    return null;
  }

  return (
    <form
      noValidate
      className="flex max-w-xl flex-col gap-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setSent(false);
        setError(await send(""));
        setBusy(false);
      }}
    >
      {sent ? <FormMessage tone="success">{t("sent")}</FormMessage> : null}
      {choices.length > 1 ? (
        <Field label={t("step")}>
          <ChoiceSelect value={chosen} onValueChange={setStep} options={choices.map((s) => ({ value: s, label: s === "progress_note" ? t("onlyNote") : steps(s) }))} />
        </Field>
      ) : null}
      <Field label={t("note")} optional={chosen !== "progress_note"} help={t("noteHelp")}>
        <Textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormMessage>{error}</FormMessage>
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        {t("send")}
      </Button>
      {/* Choosing the photo sends it with the step and the note above. */}
      <Field label={t("photo")} optional help={t("photoHelp")}>
        <FileUpload
          accept={[...MEDIA_PURPOSES.tracker_photo.types]}
          typesLabel={t("types")}
          maxBytes={MAX_PHOTO_PICK_BYTES}
          upload={async (file, onProgress, signal) => {
            setSent(false);
            const photo = await shrinkPhoto(file);
            if (!photo) throw new Error(t("unreadable"));
            const assetId = await uploadFile("tracker_photo", photo, text, onProgress, signal);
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
