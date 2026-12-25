"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useErrorText } from "@/components/forms/use-action-form";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { MEDIA_PURPOSES } from "@/core/media";
import type { ServiceKey } from "@/core/service-types";
import { MAX_PHOTO_PICK_BYTES, MAX_PORTFOLIO_PHOTOS } from "@/core/vendor-work";
import { shrinkPhoto } from "@/modules/media/components/shrink-photo";
import { uploadFile } from "@/modules/media/components/upload-file";
import { addPhotoAction, removePhotoAction } from "../actions";
import type { PortfolioPhoto } from "../queries";
import { REVIEW_TONES } from "./vendor-rates";

export function AddPhoto({ count, services }: { count: number; services: ServiceKey[] }) {
  const t = useTranslations("vendor.portfolio");
  const names = useTranslations("auth.services");
  const text = useErrorText();
  const [serviceKey, setServiceKey] = React.useState<ServiceKey | "">(services.length === 1 ? services[0]! : "");
  const [captionEn, setCaptionEn] = React.useState("");
  const [captionBn, setCaptionBn] = React.useState("");
  const [added, setAdded] = React.useState(false);
  if (count >= MAX_PORTFOLIO_PHOTOS) return <p className="text-charcoal-muted">{t("full")}</p>;
  return (
    <div className="flex flex-col gap-5">
      {added ? <FormMessage tone="success">{t("added")}</FormMessage> : null}
      <Field label={t("service")}>
        <ChoiceSelect
          value={serviceKey}
          onValueChange={(key) => {
            setServiceKey(key);
            setAdded(false);
          }}
          options={services.map((key) => ({ value: key, label: names(key) }))}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("captionEn")} optional>
          <Input maxLength={150} lang="en" value={captionEn} onChange={(e) => setCaptionEn(e.target.value)} />
        </Field>
        <Field label={t("captionBn")} optional>
          <Input maxLength={150} lang="bn" value={captionBn} onChange={(e) => setCaptionBn(e.target.value)} />
        </Field>
      </div>
      {/* Choosing the file sends it, so it is asked for last. */}
      {serviceKey ? (
        <Field label={t("file")}>
          <FileUpload
            accept={[...MEDIA_PURPOSES.vendor_portfolio.types]}
            typesLabel={t("types")}
            maxBytes={MAX_PHOTO_PICK_BYTES}
            upload={async (file, onProgress, signal) => {
              const photo = await shrinkPhoto(file);
              if (!photo) throw new Error(t("unreadable"));
              const assetId = await uploadFile("vendor_portfolio", photo, text, onProgress, signal);
              const saved = await addPhotoAction({ assetId, serviceKey, captionEn, captionBn }).catch(() => null);
              if (!saved?.ok) throw new Error(text(saved ? saved.error : { messageKey: "errors.offline" }));
              return { key: assetId, name: file.name, size: photo.size };
            }}
            onUploaded={() => {
              setAdded(true);
              setCaptionEn("");
              setCaptionBn("");
            }}
          />
        </Field>
      ) : null}
    </div>
  );
}

export function PhotoList({ photos }: { photos: PortfolioPhoto[] }) {
  const t = useTranslations("vendor.portfolio");
  const review = useTranslations("vendor.review");
  const names = useTranslations("auth.services");
  const locale = useLocale();
  const text = useErrorText();
  const [error, setError] = React.useState<string | null>(null);
  if (photos.length === 0) return <p className="text-charcoal-muted">{t("empty")}</p>;
  return (
    <div className="flex flex-col gap-4">
      <FormMessage>{error}</FormMessage>
      <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2">
        {photos.map((photo, i) => {
          const caption = (locale === "bn" ? photo.captionBn : photo.captionEn) || photo.captionEn || photo.captionBn;
          const name = caption || t("photoOf", { service: names(photo.serviceKey), number: photos.length - i });
          return (
            <li key={photo.id} className="flex flex-col gap-2">
              {/* Private photos come from our own address, so next/image has nothing to add. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt={name} loading="lazy" className="aspect-4/3 w-full rounded-panel bg-ivory-deep object-cover" />
              <div className="flex flex-col items-start gap-1">
                {caption ? <h3 className="font-medium wrap-anywhere">{caption}</h3> : null}
                <p className="text-small text-charcoal-muted">{names(photo.serviceKey)}</p>
                <StatusPill tone={REVIEW_TONES[photo.status]}>{review(photo.status)}</StatusPill>
                {photo.reason ? <p className="wrap-anywhere">{t("reason", { reason: photo.reason })}</p> : null}
                <ConfirmDialog
                  title={t("removeTitle")}
                  description={t("removeBody")}
                  confirmLabel={t("remove")}
                  destructive
                  trigger={
                    <Button variant="quiet" size="sm" className="-ml-3" aria-label={t("removeNamed", { name })}>
                      {t("remove")}
                    </Button>
                  }
                  onConfirm={async () => {
                    const result = await removePhotoAction(photo.id).catch(() => null);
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
