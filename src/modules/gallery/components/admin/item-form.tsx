"use client";

import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveGalleryItemAction } from "../../actions";
import { BUDGET_LABELS, BUDGET_RANGES, GUEST_LABELS, GUEST_RANGES } from "../../constants";
import { galleryItemForm, type GalleryItemFormValues } from "../../schema";
import { Choice } from "./choice";
import type { TagOptions } from "./gallery-list";

export function GalleryItemForm({ values, options }: { values: GalleryItemFormValues; options: TagOptions }) {
  const save = useVersionedSave(values.version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: galleryItemForm,
    defaultValues: values,
    action: (v) => save((version) => saveGalleryItemAction({ ...v, version })),
  });
  const choice = (name: "eventTypeId" | "themeId" | "budgetRange" | "guestRange", label: string, list: { value: string; label: string }[]) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Field label={label} optional error={errorFor(name)}>
          <Choice value={field.value} onChange={field.onChange} empty="Not stated" options={list} />
        </Field>
      )}
    />
  );
  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Title (English)" optional help="Also read out to people who cannot see the photo." error={errorFor("titleEn")}>
          <Input {...form.register("titleEn")} />
        </Field>
        <Field label="Title (Bengali)" optional error={errorFor("titleBn")}>
          <Input lang="bn" {...form.register("titleBn")} />
        </Field>
        <Field label="Caption (English)" optional error={errorFor("captionEn")}>
          <Textarea rows={3} {...form.register("captionEn")} />
        </Field>
        <Field label="Caption (Bengali)" optional error={errorFor("captionBn")}>
          <Textarea rows={3} lang="bn" {...form.register("captionBn")} />
        </Field>
        {choice("eventTypeId", "Event type", options.eventTypes)}
        {choice("themeId", "Theme", options.themes)}
        {choice("budgetRange", "Budget", BUDGET_RANGES.map((b) => ({ value: b, label: BUDGET_LABELS[b] })))}
        {choice("guestRange", "Guests", GUEST_RANGES.map((g) => ({ value: g, label: GUEST_LABELS[g] })))}
        <Field label="Event date" optional help="Only you see this." error={errorFor("eventDate")}>
          <Input type="date" {...form.register("eventDate")} />
        </Field>
        <Field label="Consent note" optional help="Who agreed, and how. Only you see this." error={errorFor("consentNote")}>
          <Input {...form.register("consentNote")} />
        </Field>
      </div>
      <Controller
        control={form.control}
        name="categoryIds"
        render={({ field }) => (
          <fieldset>
            <legend className="mb-1 font-medium">Services shown</legend>
            <ul className="grid gap-x-6 sm:grid-cols-2 md:grid-cols-3">
              {options.categories.map((c) => (
                <li key={c.value} className="flex min-h-11 items-center gap-3">
                  <Checkbox
                    id={`service-${c.value}`}
                    checked={field.value.includes(c.value)}
                    onCheckedChange={(on) => field.onChange(on === true ? [...field.value, c.value] : field.value.filter((v) => v !== c.value))}
                  />
                  <label htmlFor={`service-${c.value}`}>{c.label}</label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
      />
      <Controller
        control={form.control}
        name="featured"
        render={({ field }) => (
          <span className="flex min-h-11 items-center gap-3">
            <Checkbox id="featured" checked={field.value} onCheckedChange={(on) => field.onChange(on === true)} />
            <label htmlFor="featured">Show on the home page</label>
          </span>
        )}
      />
      {saved ? <FormMessage tone="success">Saved.</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        Save changes
      </Button>
    </form>
  );
}
