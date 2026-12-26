"use client";

import { XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";
import { useFieldArray } from "react-hook-form";
import { THEME_ILLUSTRATION_KEYS, ThemeIllustration } from "@/components/brand/illustrations";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm, useErrorText } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { PanelSection } from "@/components/panel/section";
import { type LightboxItem, PictureGrid } from "@/components/site/lightbox";
import { PictureNote } from "@/components/site/site-picture";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/command";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CONCEPT_LIMITS } from "@/core/concepts";
import { Link, useRouter } from "@/lib/i18n/navigation";
import { DECOR_AREAS } from "@/modules/themes/constants";
import { removeConceptAction, saveConceptAction, suitablePicturesAction } from "../actions";
import type { StudioChoices } from "../queries";
import { conceptForm, type ConceptValues } from "../schema";

/** A look to read, change, keep and use (AI-05). The same for one that was suggested and one put together by hand. */
export function LookEditor({ look, choices }: { look: ConceptValues; choices: StudioChoices }) {
  const t = useTranslations("studio.look");
  const areaName = useTranslations("studio.areas");
  const locale = useLocale() === "bn" ? "bn" : "en";
  const router = useRouter();
  const save = useVersionedSave(look.version);
  const { form, submit, errorFor, formError, busy, saved } = useActionForm({
    schema: conceptForm,
    defaultValues: look,
    action: (values) => save((version) => saveConceptAction({ ...values, version })),
    onSuccess: (id) => {
      if (!look.id) router.replace(`/account/design-studio/${id}`);
    },
  });
  const palette = useFieldArray({ control: form.control, name: "palette" });
  const serviceIds = form.watch("serviceIds");
  const services = choices.services.map((s) => ({ id: s.id, name: s.name[locale], label: `${s.name[locale]}, ${s.category[locale]}` }));
  const pick = (ids: string[]) => form.setValue("serviceIds", ids, { shouldDirty: true });
  const theme = choices.themes.find((x) => x.id === look.themeId);
  return (
    <>
      <form onSubmit={submit} noValidate>
        {look.source === "assisted" ? (
          <div className="mb-8 flex max-w-3xl flex-col items-start gap-2 rounded-panel border border-line bg-white p-4">
            <StatusPill tone="info">{t("label")}</StatusPill>
            <p>{t("labelNote")}</p>
          </div>
        ) : null}
        <PanelSection title={t("title")}>
          <div className="flex max-w-xl flex-col gap-5">
            <Field label={t("name")} error={errorFor("name")}>
              <Input {...form.register("name")} />
            </Field>
            <Field label={t("story")} optional error={errorFor("story")}>
              <Textarea rows={5} {...form.register("story")} />
            </Field>
            {palette.fields.length > 0 ? (
              <div>
                <h3 className="mb-2 font-medium">{t("colours")}</h3>
                <ul className="flex flex-wrap gap-2">
                  {palette.fields.map((colour, i) => (
                    <li key={colour.id} className="inline-flex items-center gap-3 rounded-pill border border-line bg-white pl-3">
                      <span className="size-6 rounded-pill border border-line" style={{ backgroundColor: colour.hex }} aria-hidden="true" />
                      {colour.name}
                      <button
                        type="button"
                        onClick={() => palette.remove(i)}
                        aria-label={t("removeColour", { name: colour.name || t("colour", { number: i + 1 }) })}
                        className="inline-flex size-11 items-center justify-center rounded-pill"
                      >
                        <XIcon className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </PanelSection>
        <PanelSection title={t("parts")} description={t("partsHelp")}>
          <div className="flex max-w-xl flex-col gap-5">
            {DECOR_AREAS.map((area, i) => (
              <Field key={area} label={areaName(area)} optional error={errorFor(`areas.${i}.text`)}>
                <Textarea rows={2} {...form.register(`areas.${i}.text`)} />
              </Field>
            ))}
            <Field label={t("menuMood")} optional help={t("menuMoodHelp")} error={errorFor("menuMood")}>
              <Textarea rows={2} {...form.register("menuMood")} />
            </Field>
          </div>
        </PanelSection>
        <PanelSection title={t("services")} description={t("servicesHelp")}>
          <div className="flex max-w-xl flex-col gap-3">
            <Field label={t("findService")} optional error={errorFor("serviceIds")}>
              <Combobox
                options={services.filter((s) => !serviceIds.includes(s.id)).map((s) => ({ value: s.id, label: s.label }))}
                value={null}
                onValueChange={(id) => (id && serviceIds.length < CONCEPT_LIMITS.services ? pick([...serviceIds, id]) : undefined)}
                searchPlaceholder={t("findService")}
              />
            </Field>
            <ul className="flex flex-wrap gap-2 empty:hidden">
              {serviceIds.map((id) => {
                const service = services.find((s) => s.id === id);
                return service ? (
                  <li key={id} className="inline-flex items-center rounded-pill bg-ivory-deep pl-4">
                    {service.name}
                    <button
                      type="button"
                      onClick={() => pick(serviceIds.filter((x) => x !== id))}
                      aria-label={t("removeService", { name: service.name })}
                      className="inline-flex size-11 items-center justify-center rounded-pill"
                    >
                      <XIcon className="size-4" aria-hidden="true" />
                    </button>
                  </li>
                ) : null;
              })}
            </ul>
          </div>
        </PanelSection>
        <div className="flex flex-col items-start gap-4 border-t border-line pt-6">
          <FormMessage>{formError}</FormMessage>
          {saved ? <FormMessage tone="success">{t("saved")}</FormMessage> : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={busy}>
              {t("save")}
            </Button>
            {look.id ? (
              <>
                <Button asChild variant="secondary">
                  <Link href={{ pathname: "/build/event", query: { concept: look.id } }} prefetch={false}>
                    {t("use")}
                  </Link>
                </Button>
                <RemoveLook id={look.id} />
              </>
            ) : null}
          </div>
          {look.id ? <p className="text-small text-charcoal-muted">{t("useHelp")}</p> : null}
        </div>
      </form>
      <div className="mt-8 border-t border-line pt-8">
        <PanelSection title={t("pictures")} description={t("picturesHelp")}>
          <Pictures themeId={look.themeId} eventTypeId={look.eventTypeId} serviceIds={serviceIds} drawing={theme?.slug} />
        </PanelSection>
      </div>
    </>
  );
}

function RemoveLook({ id }: { id: string }) {
  const t = useTranslations("studio.look");
  const text = useErrorText();
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <>
      <ConfirmDialog
        title={t("removeTitle")}
        description={t("removeBody")}
        confirmLabel={t("remove")}
        destructive
        trigger={<Button variant="quiet">{t("remove")}</Button>}
        onConfirm={async () => {
          const result = await removeConceptAction(id).catch(() => null);
          if (result?.ok) return router.replace("/account/design-studio");
          setError(text(result ? result.error : { messageKey: "errors.offline" }));
        }}
      />
      <FormMessage>{error}</FormMessage>
    </>
  );
}

/** Real photos by their tags, and the drawing of the theme, which is marked as a drawing (AI-03). */
function Pictures({ themeId, eventTypeId, serviceIds, drawing }: { themeId: string; eventTypeId: string; serviceIds: string[]; drawing: string | undefined }) {
  const t = useTranslations("studio.look");
  const [items, setItems] = React.useState<LightboxItem[] | null>(null);
  const asked = JSON.stringify({ themeId, eventTypeId, serviceIds });
  React.useEffect(() => {
    let current = true;
    void suitablePicturesAction(JSON.parse(asked))
      .then((result) => {
        if (current && result.ok) setItems(result.data);
      })
      .catch(() => undefined); // without a connection there are no pictures, and nothing else is lost
    return () => {
      current = false;
    };
  }, [asked]);
  const kind = THEME_ILLUSTRATION_KEYS.find((k) => k === drawing);
  return (
    <div className="flex flex-col gap-6">
      {kind ? (
        <div className="relative flex aspect-4/3 w-full max-w-xs items-center justify-center rounded-panel bg-ivory-deep text-forest">
          <ThemeIllustration kind={kind} className="h-3/5 w-4/5" />
          <PictureNote>{t("inspiration")}</PictureNote>
        </div>
      ) : null}
      {items && items.length > 0 ? (
        <PictureGrid items={items} sizes="(min-width: 1024px) 25vw, 50vw" className="grid grid-cols-2 gap-3 lg:grid-cols-3" itemClassName="aspect-4/3" />
      ) : null}
      {items?.length === 0 ? <p className="text-charcoal-muted">{t("noPictures")}</p> : null}
    </div>
  );
}
