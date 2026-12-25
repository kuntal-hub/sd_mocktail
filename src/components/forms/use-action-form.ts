"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import * as React from "react";
import { type DefaultValues, type FieldValues, type Path, useForm } from "react-hook-form";
import type { z } from "zod";
import type { Result, ResultError } from "@/core/result";

/** Shows a translation key such as "validation.phone" in the reader's language. */
export function useErrorText(): (error: Pick<ResultError, "messageKey" | "values">) => string {
  const t = useTranslations();
  return React.useCallback((error) => t(error.messageKey as never, error.values as never), [t]);
}

/**
 * One form talking to one server action (TECH-08, §19.4). The browser checks with the same Zod schema
 * as the server; server errors land on their fields; whatever was typed always stays.
 * The page may redirect on success, so `onSuccess` is optional.
 */
export function useActionForm<Schema extends z.ZodType<FieldValues, FieldValues>, Data>(options: {
  schema: Schema;
  defaultValues: DefaultValues<z.input<Schema>>;
  action: (values: z.input<Schema>) => Promise<Result<Data>>;
  onSuccess?: (data: Data, values: z.input<Schema>) => void;
}) {
  type Input = z.input<Schema>;
  const { schema, defaultValues, action, onSuccess } = options;
  const text = useErrorText();
  const [formError, setFormError] = React.useState<string | null>(null);
  // True only while the last attempt was a success; a refused one must never stand next to "Saved".
  const [saved, setSaved] = React.useState(false);
  const form = useForm<Input>({
    // The raw typed values are sent; the server parses them again with the same schema.
    resolver: zodResolver(schema, undefined, { raw: true }) as never,
    defaultValues,
    // Checking on blur would push the submit button down in the middle of a click.
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const startOver = () => {
    setFormError(null);
    setSaved(false);
  };
  const submit = form.handleSubmit(async (values) => {
    startOver();
    let result: Result<Data>;
    try {
      result = await action(values);
    } catch (error) {
      if (isNavigation(error)) {
        form.reset(); // the page stays hidden in the browser; do not leave a password in it
        throw error;
      }
      setFormError(text({ messageKey: "errors.offline" }));
      return;
    }
    if (!result) {
      form.reset(); // the action redirected; same reason
      return;
    }
    if (result.ok) {
      onSuccess?.(result.data, values);
      setSaved(true);
      return;
    }
    let placed = false;
    for (const [name, messageKey] of Object.entries(result.error.fieldErrors ?? {})) {
      if (!(name.split(".")[0]! in values)) continue;
      form.setError(name as Path<Input>, { message: messageKey }, { shouldFocus: !placed });
      placed = true;
    }
    if (!placed) setFormError(text(result.error));
  }, startOver);

  /** The translated error under a field, or undefined. */
  const errorFor = (name: Path<Input>): string | undefined => {
    const error = form.getFieldState(name, form.formState).error;
    // A rule about a whole list ("must total 100%") is put on the list's root by the resolver.
    const message = error?.message ?? error?.root?.message;
    return message ? text({ messageKey: message }) : undefined;
  };

  return { form, submit, formError, setFormError, errorFor, saved, busy: form.formState.isSubmitting };
}

/** Next.js signals redirects by throwing; those must reach the router. */
function isNavigation(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}
