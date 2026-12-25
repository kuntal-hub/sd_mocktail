"use client";

import * as React from "react";
import { useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { FileUpload, type UploadedFile } from "@/components/ui/file-upload";
import { MEDIA_PURPOSES } from "@/core/media";
import { uploadFile } from "@/modules/media/components/upload-file";
import { attachBillAction } from "../../actions";

type FieldProps = { id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean };

/** Sends the bill to private storage. `after` can use the stored file before the upload counts as done. */
function BillFile({
  after,
  onUploaded,
  ...field
}: FieldProps & { after?: (assetId: string) => Promise<void>; onUploaded: (file: UploadedFile) => void }) {
  const text = useErrorText();
  const rule = MEDIA_PURPOSES.bill;
  return (
    <FileUpload
      {...field}
      accept={[...rule.types]}
      typesLabel="PDF, JPG, PNG or WebP"
      maxBytes={rule.maxBytes}
      upload={async (file, onProgress, signal) => {
        const assetId = await uploadFile("bill", file, text, onProgress, signal);
        await after?.(assetId);
        return { key: assetId, name: file.name, size: file.size };
      }}
      onUploaded={onUploaded}
    />
  );
}

/** Chooses the bill for a new expense; it is attached when the expense is saved. */
export function BillField({ value, onChange, ...field }: FieldProps & { value: string; onChange: (assetId: string) => void }) {
  const [name, setName] = React.useState("");
  if (!value) {
    return (
      <BillFile
        {...field}
        onUploaded={(file) => {
          setName(file.name);
          onChange(file.key);
        }}
      />
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 rounded-panel border border-line bg-white py-2 pr-2 pl-4">
      <span className="min-w-0 wrap-anywhere" role="status">
        {name} is ready
      </span>
      <Button type="button" variant="quiet" size="sm" onClick={() => onChange("")}>
        Choose another
      </Button>
    </div>
  );
}

/** Adds the bill to an expense that has none. The page then shows it instead of this. */
export function AddBill({ expenseId }: { expenseId: string }) {
  const text = useErrorText();
  return (
    <BillFile
      after={async (assetId) => {
        const saved = await attachBillAction({ id: expenseId, assetId }).catch(() => null);
        if (!saved?.ok) throw new Error(text(saved ? saved.error : { messageKey: "errors.offline" }));
      }}
      onUploaded={() => {}}
    />
  );
}
