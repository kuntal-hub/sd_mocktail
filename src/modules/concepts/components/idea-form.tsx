"use client";

import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { Controller } from "react-hook-form";
import { ChoiceSelect } from "@/components/forms/choice-select";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Textarea } from "@/components/ui/textarea";
import { shrinkPhoto } from "@/modules/media/components/shrink-photo";
import { DECOR_AREAS } from "@/modules/themes/constants";
import { askForIdeaAction } from "../actions";
import type { StudioChoices } from "../queries";
import { type ConceptValues, ideaForm, MAX_PHOTO_TEXT } from "../schema";
import { BasicFields, emptyLook } from "./fields";

/** A photo drawn anew and small, as base64: nothing a phone wrote into it goes along. "" when it cannot be used. */
async function photoText(file: File): Promise<string> {
  for (const side of [1024, 640]) {
    const small = await shrinkPhoto(file, side);
    if (!small) return "";
    const url = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(small);
    });
    const text = url.slice(url.indexOf(",") + 1);
    if (text && text.length <= MAX_PHOTO_TEXT) return text;
  }
  return "";
}

/** What the customer has in mind (AI-01). The notice about the picture stands before the button that takes it (AI-07). */
export function IdeaForm({
  choices,
  themeId,
  onIdea,
  onInstead,
}: {
  choices: StudioChoices;
  themeId: string;
  onIdea: (look: ConceptValues) => void;
  onInstead: (reason: "limit" | "failed") => void;
}) {
  const t = useTranslations("studio");
  const locale = useLocale() === "bn" ? "bn" : "en";
  const [photoName, setPhotoName] = React.useState("");
  const [photoError, setPhotoError] = React.useState(false);
  const picker = React.useRef<HTMLInputElement>(null);
  const { form, submit, errorFor, formError, busy } = useActionForm({
    schema: ideaForm,
    defaultValues: { eventTypeId: "", themeId, setting: "", budget: null, colours: "", wishes: "", photo: "" },
    action: askForIdeaAction,
    onSuccess: (result, values) => {
      if (result.kind === "planner") return onInstead(result.reason);
      const { look } = result;
      onIdea(
        emptyLook({
          ...look,
          source: "assisted",
          eventTypeId: values.eventTypeId,
          themeId: values.themeId,
          setting: values.setting,
          areas: DECOR_AREAS.map((area) => ({ area, text: look.areas.find((a) => a.area === area)?.text ?? "" })),
        }),
      );
    },
  });
  const [eventTypeId, setting] = form.watch(["eventTypeId", "setting"]);
  const takePhoto = async (file: File | undefined) => {
    if (picker.current) picker.current.value = "";
    if (!file) return;
    const text = await photoText(file);
    setPhotoError(!text);
    setPhotoName(text ? file.name : "");
    form.setValue("photo", text);
  };
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <BasicFields
        choices={choices}
        value={{ eventTypeId, setting }}
        onChange={(v) => {
          form.setValue("eventTypeId", v.eventTypeId);
          form.setValue("setting", v.setting);
        }}
      />
      <Controller
        control={form.control}
        name="themeId"
        render={({ field }) => (
          <Field label={t("theme")} optional error={errorFor("themeId")}>
            <ChoiceSelect value={field.value} onValueChange={field.onChange} options={[{ value: "", label: t("idea.anyTheme") }, ...choices.themes.map((x) => ({ value: x.id, label: x.name[locale] }))]} />
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="budget"
        render={({ field: { onChange, ...field } }) => (
          <Field label={t("idea.budget")} optional help={t("idea.budgetHelp")} error={errorFor("budget")}>
            <MoneyInput {...field} onValueChange={onChange} />
          </Field>
        )}
      />
      <Field label={t("idea.colours")} optional help={t("idea.coloursHelp")} error={errorFor("colours")}>
        <Input {...form.register("colours")} />
      </Field>
      <Field label={t("idea.wishes")} optional help={t("idea.wishesHelp")} error={errorFor("wishes")}>
        <Textarea rows={4} {...form.register("wishes")} />
      </Field>
      <fieldset className="flex flex-col items-start gap-3 rounded-panel border border-line bg-white p-4">
        <legend className="px-1 font-medium">{t("idea.photo")}</legend>
        <p id="photo-notice" className="text-small">
          {t("idea.photoNotice")}
        </p>
        <input ref={picker} type="file" accept="image/*" aria-label={t("idea.photo")} className="sr-only" tabIndex={-1} onChange={(e) => void takePhoto(e.target.files?.[0])} />
        {photoName ? (
          <>
            <p role="status" className="wrap-anywhere">
              {t("idea.photoChosen", { name: photoName })}
            </p>
            <Button
              variant="quiet"
              size="sm"
              className="-ml-4"
              onClick={() => {
                setPhotoName("");
                form.setValue("photo", "");
              }}
            >
              {t("idea.photoRemove")}
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" aria-describedby="photo-notice" onClick={() => picker.current?.click()}>
            {t("idea.photoChoose")}
          </Button>
        )}
        <FormMessage>{photoError ? t("errors.photo") : errorFor("photo")}</FormMessage>
      </fieldset>
      <FormMessage>{formError}</FormMessage>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" loading={busy}>
          {t("idea.make")}
        </Button>
        <p role="status" className="text-small text-charcoal-muted">
          {busy ? t("idea.working") : null}
        </p>
      </div>
    </form>
  );
}
