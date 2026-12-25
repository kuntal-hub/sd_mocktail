"use client";

import { Controller, useFieldArray } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveThemeAction } from "../../actions";
import { type DecorArea, PALETTE_SIZE } from "../../constants";
import { themeForm, type ThemeFormValues } from "../../schema";

const AREAS: Record<DecorArea, string> = {
  entrance: "Entrance",
  stage: "Stage",
  seating: "Seating",
  tables: "Tables",
  lighting: "Lighting",
  flowers: "Flowers",
};

/** One theme collection (§14.8): its words, colours, ideas and the services that suit it. */
export function ThemeForm({ values, categories }: { values: ThemeFormValues; categories: { slug: string; name: string }[] }) {
  const save = useVersionedSave(values.version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: themeForm,
    defaultValues: values,
    action: (v) => save((version) => saveThemeAction({ ...v, version })),
  });
  const palette = useFieldArray({ control: form.control, name: "palette" });
  return (
    <form onSubmit={submit} noValidate>
      <PanelSection title="Name and story">
        <div className="flex flex-col gap-5">
          <Field label="Name (English)" error={errorFor("nameEn")}>
            <Input {...form.register("nameEn")} />
          </Field>
          <Field label="Name (Bengali)" optional error={errorFor("nameBn")}>
            <Input lang="bn" {...form.register("nameBn")} />
          </Field>
          <Field label="Story (English)" error={errorFor("storyEn")}>
            <Textarea rows={5} {...form.register("storyEn")} />
          </Field>
          <Field label="Story (Bengali)" optional error={errorFor("storyBn")}>
            <Textarea rows={5} lang="bn" {...form.register("storyBn")} />
          </Field>
          <Controller
            control={form.control}
            name="active"
            render={({ field }) => (
              <span className="flex min-h-11 items-center gap-3">
                <Checkbox id="active" checked={field.value} onCheckedChange={(on) => field.onChange(on === true)} />
                <label htmlFor="active">Show this collection on the website</label>
              </span>
            )}
          />
        </div>
      </PanelSection>
      <PanelSection title="Colours" description={`Up to ${PALETTE_SIZE}. Shown as swatches with their names.`}>
        <ul className="flex flex-col gap-4">
          {palette.fields.map((row, i) => (
            <li key={row.id} className="grid grid-cols-[auto_1fr] gap-3 rounded-panel border border-line bg-white p-4 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end">
              <Field label="Colour" error={errorFor(`palette.${i}.hex`)}>
                <input type="color" className="h-11 w-16 cursor-pointer rounded-crisp border border-line-strong bg-white p-1" {...form.register(`palette.${i}.hex`)} />
              </Field>
              <Field label="Name (English)" error={errorFor(`palette.${i}.nameEn`)}>
                <Input {...form.register(`palette.${i}.nameEn`)} />
              </Field>
              <Field label="Name (Bengali)" optional className="col-span-2 sm:col-span-1">
                <Input lang="bn" {...form.register(`palette.${i}.nameBn`)} />
              </Field>
              <Button type="button" variant="quiet" size="sm" className="col-span-2 sm:col-span-1" aria-label={`Remove colour ${i + 1}`} onClick={() => palette.remove(i)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
        <FormMessage className="mt-3">{errorFor("palette")}</FormMessage>
        {palette.fields.length < PALETTE_SIZE ? (
          <Button type="button" variant="secondary" size="sm" className="mt-4" onClick={() => palette.append({ hex: "#D6B36A", nameEn: "", nameBn: "" })}>
            Add colour
          </Button>
        ) : null}
      </PanelSection>
      <PanelSection title="Décor ideas" description="An idea you leave empty is not shown.">
        <div className="flex flex-col gap-6">
          {values.ideas.map((idea, i) => (
            <fieldset key={idea.area} className="flex flex-col gap-3">
              <legend className="mb-1 font-medium text-forest">{AREAS[idea.area]}</legend>
              <Field label={`${AREAS[idea.area]} idea (English)`} optional error={errorFor(`ideas.${i}.en`)}>
                <Textarea rows={2} {...form.register(`ideas.${i}.en`)} />
              </Field>
              <Field label={`${AREAS[idea.area]} idea (Bengali)`} optional error={errorFor(`ideas.${i}.bn`)}>
                <Textarea rows={2} lang="bn" {...form.register(`ideas.${i}.bn`)} />
              </Field>
            </fieldset>
          ))}
        </div>
      </PanelSection>
      <PanelSection title="Services that suit it" description="Shown as links under the theme.">
        <Controller
          control={form.control}
          name="categories"
          render={({ field }) => (
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {categories.map((c) => (
                <li key={c.slug} className="flex min-h-11 items-center gap-3">
                  <Checkbox
                    id={`category-${c.slug}`}
                    checked={field.value.includes(c.slug)}
                    onCheckedChange={(on) => field.onChange(on === true ? [...field.value, c.slug] : field.value.filter((s) => s !== c.slug))}
                  />
                  <label htmlFor={`category-${c.slug}`}>{c.name}</label>
                </li>
              ))}
            </ul>
          )}
        />
      </PanelSection>
      <div className="flex flex-col items-start gap-4 border-t border-line pt-6">
        {saved ? <FormMessage tone="success">Saved. The website shows it now.</FormMessage> : null}
        <FormMessage>{formError}</FormMessage>
        <Button type="submit" loading={busy}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
