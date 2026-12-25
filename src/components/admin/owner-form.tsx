"use client";

import * as React from "react";
import type { DefaultValues, FieldValues, Path, PathValue } from "react-hook-form";
import type { z } from "zod";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button } from "@/components/ui/button";
import type { Result } from "@/core/result";

/**
 * A form of the owner panel for one record with a version. On top of useActionForm it counts the
 * version, moves the focus to the first wrong field of any kind (also a select or a table cell), and
 * gives `bind(name)` for fields that take a value instead of a plain input.
 */
export function useOwnerForm<Schema extends z.ZodType<FieldValues, FieldValues>, Data>(options: {
  schema: Schema;
  values: z.input<Schema> & { version: number };
  action: (values: z.input<Schema>) => Promise<Result<Data>>;
  onSuccess?: (data: Data, values: z.input<Schema>) => void;
}) {
  type Input = z.input<Schema>;
  const { schema, values: initial, action, onSuccess } = options;
  const save = useVersionedSave(initial.version);
  const api = useActionForm<Schema, Data>({
    schema,
    defaultValues: initial as DefaultValues<Input>,
    action: (values) => save((version) => action({ ...values, version })),
    onSuccess,
  });
  const { form } = api;
  const { isSubmitted, errors } = form.formState;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    const element = event.currentTarget;
    await api.submit(event);
    // After the errors are on the page.
    setTimeout(() => {
      if (!element.contains(document.activeElement) || document.activeElement?.getAttribute("aria-invalid") !== "true") {
        element.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      }
    });
  };

  const bind = <Name extends Path<Input>>(name: Name) => ({
    value: form.watch(name),
    onValueChange: (value: PathValue<Input, Name>) =>
      form.setValue(name, value, { shouldDirty: true, shouldValidate: isSubmitted }),
  });

  return { ...api, submit, bind, invalid: isSubmitted && Object.keys(errors).length > 0 };
}

/** The end of every owner form: what happened, then the button. */
export function FormEnd({
  label,
  busy,
  saved,
  savedText = "Saved.",
  invalid,
  formError,
  children,
}: {
  label: string;
  busy: boolean;
  saved?: boolean;
  savedText?: string;
  invalid?: boolean;
  formError?: string | null;
  /** further buttons */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex max-w-xl flex-col items-start gap-4">
      {saved ? <FormMessage tone="success">{savedText}</FormMessage> : null}
      <FormMessage>{formError ?? (invalid ? "Not saved yet. The fields marked in red need another look." : null)}</FormMessage>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {label}
        </Button>
        {children}
      </div>
    </div>
  );
}
