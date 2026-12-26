"use client";

import { toast } from "sonner";
import { useErrorText } from "@/components/forms/use-action-form";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { MEDIA_PURPOSES } from "@/core/media";
import type { Result } from "@/core/result";
import { uploadFile } from "@/modules/media/components/upload-file";

/** Uploads one picture and hands its id to `attach`, which checks the stored file on the server. */
export function PictureUpload({
  purpose,
  label,
  help,
  done,
  attach,
}: {
  purpose: "service" | "dish" | "package";
  label: string;
  help?: string;
  done: string;
  attach: (assetId: string) => Promise<Result<unknown>>;
}) {
  const text = useErrorText();
  const rule = MEDIA_PURPOSES[purpose];
  return (
    <Field label={label} help={help}>
      <FileUpload
        accept={[...rule.types]}
        typesLabel="JPG, PNG or WebP"
        maxBytes={rule.maxBytes}
        upload={async (file, onProgress, signal) => {
          const assetId = await uploadFile(purpose, file, text, onProgress, signal);
          const result = await attach(assetId).catch(() => null);
          if (!result?.ok) throw new Error(text(result ? result.error : { messageKey: "errors.offline" }));
          return { key: assetId, name: file.name, size: file.size };
        }}
        onUploaded={() => toast.success(done)}
      />
    </Field>
  );
}
