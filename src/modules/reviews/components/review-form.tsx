"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MEDIA_PURPOSES } from "@/core/media";
import { MAX_REVIEW_PHOTOS } from "@/core/reviews";
import { MAX_PHOTO_PICK_BYTES } from "@/core/vendor-work";
import { shrinkPhoto } from "@/modules/media/components/shrink-photo";
import { uploadFile } from "@/modules/media/components/upload-file";
import { submitReviewAction } from "../actions";
import type { ReviewPage } from "../queries";
import { reviewForm } from "../schema";
import { RatingInput } from "./rating-input";

/** Stars for the event and, if they like, for each service; their words and a few photos (REV-01, CUS-10). */
export function ReviewForm({ bookingId, name, services }: { bookingId: string; name: string; services: ReviewPage["services"] }) {
  const t = useTranslations("reviews");
  const locale = useLocale() === "bn" ? "bn" : "en";
  const text = useErrorText();
  const [photos, setPhotos] = React.useState<{ id: string; url: string }[]>([]);
  const picked = React.useRef<File | null>(null);
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: reviewForm,
    defaultValues: { bookingId, overall: 0, services: [] as { categoryId: string; rating: number }[], text: "", name, photoIds: [] as string[] },
    action: submitReviewAction,
  });
  const rated = form.watch("services");
  const rate = (categoryId: string, rating: number) => form.setValue("services", [...rated.filter((s) => s.categoryId !== categoryId), { categoryId, rating }]);
  const keep = (next: typeof photos) => {
    setPhotos(next);
    form.setValue("photoIds", next.map((p) => p.id));
  };
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-6">
      <RatingInput
        label={t("overall")}
        value={form.watch("overall")}
        onChange={(value) => form.setValue("overall", value, { shouldValidate: form.formState.isSubmitted })}
        error={errorFor("overall")}
      />
      {services.length > 0 ? (
        <section aria-labelledby="per-service" className="flex flex-col gap-4 border-y border-line py-5">
          <div>
            <h3 id="per-service" className="font-display text-h4 text-forest">
              {t("perService")}
            </h3>
            <p className="text-charcoal-muted">{t("perServiceHelp")}</p>
          </div>
          {services.map((s) => (
            <RatingInput key={s.categoryId} label={s.name[locale] || s.name.en} value={rated.find((r) => r.categoryId === s.categoryId)?.rating ?? 0} onChange={(value) => rate(s.categoryId, value)} />
          ))}
        </section>
      ) : null}
      <Field label={t("text")} help={t("textHelp")} error={errorFor("text")}>
        <Textarea rows={5} maxLength={1500} {...form.register("text")} />
      </Field>
      <Field label={t("name")} help={t("nameHelp")} error={errorFor("name")}>
        <Input maxLength={100} {...form.register("name")} />
      </Field>
      {photos.length > 0 ? (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {photos.map((p, i) => (
            <li key={p.id} className="flex flex-col items-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={t("photoNumber", { number: i + 1 })} className="aspect-square w-full rounded-crisp bg-ivory-deep object-cover" />
              <Button variant="quiet" size="sm" className="-ml-3" aria-label={`${t("removePhoto")}: ${i + 1}`} onClick={() => keep(photos.filter((x) => x.id !== p.id))}>
                {t("removePhoto")}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {photos.length < MAX_REVIEW_PHOTOS ? (
        <Field label={t("photos")} optional help={t("photosHelp", { max: MAX_REVIEW_PHOTOS })}>
          <FileUpload
            accept={[...MEDIA_PURPOSES.review_photo.types]}
            typesLabel={t("photoTypes")}
            maxBytes={MAX_PHOTO_PICK_BYTES}
            upload={async (file, onProgress, signal) => {
              const small = await shrinkPhoto(file);
              if (!small) throw new Error(t("photoUnreadable"));
              picked.current = small;
              const id = await uploadFile("review_photo", small, text, onProgress, signal);
              return { key: id, name: file.name, size: small.size };
            }}
            onUploaded={({ key }) => keep([...photos, { id: key, url: URL.createObjectURL(picked.current!) }])}
          />
        </Field>
      ) : null}
      <p className="text-charcoal-muted">{t("final")}</p>
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        {t("send")}
      </Button>
    </form>
  );
}
