"use client";

import * as React from "react";
import type { DefaultValues, FieldValues, Resolver } from "react-hook-form";
import type { z } from "zod";
import type { Result } from "@/core/result";
import { useCheckedForm } from "./use-checked-form";

/**
 * `useActionForm` for the public website. The rules, and Zod with them (47 KB), are fetched when the
 * visitor first enters a field: reading the page does not wait for them (D-243). Should they be out of
 * reach, the form is sent unchecked; the server checks everything anyway.
 */
export function useLateActionForm<Schema extends z.ZodType<FieldValues, FieldValues>, Data>({
  loadSchema,
  ...options
}: {
  /** e.g. `() => import("../schema").then((m) => m.contactForm)` */
  loadSchema: () => Promise<Schema>;
  defaultValues: DefaultValues<z.input<Schema>>;
  action: (values: z.input<Schema>) => Promise<Result<Data>>;
  onSuccess?: (data: Data, values: z.input<Schema>) => void;
}) {
  type Input = z.input<Schema>;
  const rules = async (): Promise<Resolver<Input> | null> => {
    try {
      const [{ zodResolver }, schema] = await Promise.all([import("@hookform/resolvers/zod"), loadSchema()]);
      return zodResolver(schema, undefined, { raw: true }) as never;
    } catch {
      return null;
    }
  };
  const early = React.useEffectEvent(() => void rules());
  React.useEffect(() => {
    const load = () => early();
    document.addEventListener("focusin", load, { once: true });
    return () => document.removeEventListener("focusin", load);
  }, []);
  return useCheckedForm<Input, Data>({
    ...options,
    resolver: async (values, context, settings) => {
      const check = await rules();
      return check ? check(values, context, settings) : { values: values as never, errors: {} };
    },
  });
}
