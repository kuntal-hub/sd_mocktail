"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { MEDIA_PURPOSES } from "@/core/media";
import { cn } from "@/lib/utils";
import { uploadFile } from "@/modules/media/components/upload-file";
import { addPhotoAction, addVideoAction, addYoutubeAction } from "../../actions";
import { youtubeForm } from "../../schema";

interface Row {
  name: string;
  state: "waiting" | "working" | "done" | "failed";
  message?: string;
}

/** Many photos at once (GAL-03): one after another, each with its own result, so one bad file never stops the rest. */
export function AddPhotos() {
  const text = useErrorText();
  const router = useRouter();
  const inputId = React.useId();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [busy, setBusy] = React.useState(false);
  const rule = MEDIA_PURPOSES.photo;
  const patch = (i: number, change: Partial<Row>) => setRows((all) => all.map((r, k) => (k === i ? { ...r, ...change } : r)));

  async function addAll(files: File[]) {
    setBusy(true);
    setRows(files.map((f) => ({ name: f.name, state: "waiting" })));
    for (const [i, file] of files.entries()) {
      patch(i, { state: "working" });
      try {
        const assetId = await uploadFile("photo", file, text, () => undefined, new AbortController().signal);
        const result = await addPhotoAction(assetId);
        patch(i, result.ok ? { state: "done" } : { state: "failed", message: text(result.error) });
      } catch (error) {
        patch(i, { state: "failed", message: error instanceof Error ? error.message : text({ messageKey: "errors.offline" }) });
      }
    }
    setBusy(false);
    router.refresh();
  }

  const finished = rows.filter((r) => r.state === "done").length;
  const failed = rows.filter((r) => r.state === "failed");
  return (
    <div className="flex flex-col gap-4">
      <div>
        <label
          htmlFor={inputId}
          className={cn(
            buttonVariants(),
            "cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--focus-ring)",
            busy && "pointer-events-none opacity-60",
          )}
        >
          Choose photos
          <input
            id={inputId}
            type="file"
            multiple
            accept={rule.types.join(",")}
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length > 0) void addAll(files);
            }}
          />
        </label>
        <p className="mt-2 text-small text-charcoal-muted">
          JPG, PNG or WebP, up to {rule.maxBytes / 1_000_000} MB each. Location and camera details are removed. New photos stay unpublished until you publish them.
        </p>
      </div>
      {rows.length > 0 ? (
        <p role="status" className="font-medium">
          {busy ? `Adding ${Math.min(finished + failed.length + 1, rows.length)} of ${rows.length}…` : `${finished} of ${rows.length} added.`}
        </p>
      ) : null}
      {failed.length > 0 ? (
        <ul className="flex flex-col gap-1 rounded-crisp bg-danger-bg p-3 text-danger">
          {failed.map((r) => (
            <li key={r.name} className="wrap-anywhere">
              {r.name}: {r.message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function AddVideo() {
  const text = useErrorText();
  const router = useRouter();
  const [added, setAdded] = React.useState(false);
  const rule = MEDIA_PURPOSES.video;
  return (
    <div className="flex flex-col gap-3">
      {added ? <FormMessage tone="success">The video is in the list, unpublished.</FormMessage> : null}
      <Field label="Video file">
        <FileUpload
          accept={[...rule.types]}
          typesLabel="MP4 or WebM"
          maxBytes={rule.maxBytes}
          upload={async (file, onProgress, signal) => {
            setAdded(false);
            const assetId = await uploadFile("video", file, text, onProgress, signal);
            const result = await addVideoAction(assetId).catch(() => null);
            if (!result?.ok) throw new Error(text(result ? result.error : { messageKey: "errors.offline" }));
            return { key: assetId, name: file.name, size: file.size };
          }}
          onUploaded={() => {
            setAdded(true);
            router.refresh();
          }}
        />
      </Field>
    </div>
  );
}

export function AddYoutube() {
  const router = useRouter();
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: youtubeForm,
    defaultValues: { address: "", titleEn: "", titleBn: "" },
    action: addYoutubeAction,
    onSuccess: () => {
      form.reset();
      router.refresh();
    },
  });
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {saved ? <FormMessage tone="success">The video link is in the list, unpublished.</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      <Field label="YouTube link" help="Open the video on YouTube, choose Share and copy the link." error={errorFor("address")}>
        <Input type="url" {...form.register("address")} />
      </Field>
      <Field label="Title (English)" optional error={errorFor("titleEn")}>
        <Input {...form.register("titleEn")} />
      </Field>
      <Field label="Title (Bengali)" optional error={errorFor("titleBn")}>
        <Input lang="bn" {...form.register("titleBn")} />
      </Field>
      <Button type="submit" variant="secondary" loading={busy} className="self-start">
        Add video link
      </Button>
    </form>
  );
}
