"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDate } from "@/core/dates";
import { DOCUMENT_KINDS, type DocumentKind, MAX_VENDOR_DOCUMENTS, MEDIA_PURPOSES } from "@/core/media";
import { uploadFile } from "@/modules/media/components/upload-file";
import { addDocumentAction, removeDocumentAction } from "../actions";
import type { VendorDocument } from "../queries";

export function AddDocument({ count }: { count: number }) {
  const t = useTranslations("vendor.documents");
  const text = useErrorText();
  const [kind, setKind] = React.useState<DocumentKind | "">("");
  const [added, setAdded] = React.useState(false);
  const rule = MEDIA_PURPOSES.vendor_document;
  if (count >= MAX_VENDOR_DOCUMENTS) return <p className="text-charcoal-muted">{t("full")}</p>;
  return (
    <div className="flex flex-col gap-5">
      {added ? <FormMessage tone="success">{t("added")}</FormMessage> : null}
      <Field label={t("kind")}>
        <KindSelect
          value={kind}
          onChange={(k) => {
            setKind(k);
            setAdded(false);
          }}
        />
      </Field>
      {/* The file is asked for once its kind is known: uploading saves the document at once. */}
      {kind ? (
        <Field label={t("file")}>
          <FileUpload
            accept={[...rule.types]}
            typesLabel={t("types")}
            maxBytes={rule.maxBytes}
            upload={async (file, onProgress, signal) => {
              const assetId = await uploadFile("vendor_document", file, text, onProgress, signal);
              const saved = await addDocumentAction({ kind, assetId }).catch(() => null);
              if (!saved?.ok) throw new Error(text(saved ? saved.error : { messageKey: "errors.offline" }));
              return { key: assetId, name: file.name, size: file.size };
            }}
            onUploaded={() => {
              setAdded(true);
              setKind("");
            }}
          />
        </Field>
      ) : null}
    </div>
  );
}

function KindSelect({
  value,
  onChange,
  ...field
}: {
  value: DocumentKind | "";
  onChange: (kind: DocumentKind) => void;
  id?: string;
  "aria-describedby"?: string;
}) {
  const t = useTranslations("vendor.documents");
  return (
    <Select value={value} onValueChange={(v) => onChange(v as DocumentKind)}>
      <SelectTrigger {...field}>
        <SelectValue placeholder={t("choose")} />
      </SelectTrigger>
      <SelectContent>
        {DOCUMENT_KINDS.map((k) => (
          <SelectItem key={k} value={k}>
            {t(`kinds.${k}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function DocumentList({ documents }: { documents: VendorDocument[] }) {
  const t = useTranslations("vendor.documents");
  const locale = useLocale() as "en" | "bn";
  const text = useErrorText();
  const [error, setError] = React.useState<string | null>(null);
  if (documents.length === 0) return <p className="text-charcoal-muted">{t("empty")}</p>;
  return (
    <div className="flex flex-col gap-4">
      <FormMessage>{error}</FormMessage>
      <ul className="divide-y divide-line rounded-panel border border-line bg-white">
        {documents.map((d) => {
          const kind = t(`kinds.${d.kind}`);
          const name = d.name ?? kind;
          return (
            <li key={d.id} className="flex flex-col gap-1 p-4">
              <h3 className="font-medium">{kind}</h3>
              <p className="wrap-anywhere text-charcoal-muted">
                {d.name ?? t("missing")}
                <span className="block text-small">{formatDate(new Date(d.uploadedAt), locale)}</span>
              </p>
              <div className="-ml-3 flex flex-wrap">
                {d.name ? (
                  <Button asChild variant="quiet" size="sm">
                    <a
                      href={`/api/files/${d.id}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${t("openNamed", { kind, name })} (${t("newTab")})`}
                    >
                      {t("open")}
                    </a>
                  </Button>
                ) : null}
                <ConfirmDialog
                  title={t("removeTitle")}
                  description={t("removeBody", { name })}
                  confirmLabel={t("remove")}
                  destructive
                  trigger={
                    <Button variant="quiet" size="sm" aria-label={t("removeNamed", { kind, name })}>
                      {t("remove")}
                    </Button>
                  }
                  onConfirm={async () => {
                    const result = await removeDocumentAction(d.id).catch(() => null);
                    setError(result?.ok ? null : text(result ? result.error : { messageKey: "errors.offline" }));
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
