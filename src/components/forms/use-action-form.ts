"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { DefaultValues, FieldValues } from "react-hook-form";
import type { z } from "zod";
import type { Result } from "@/core/result";
import { useCheckedForm } from "./use-checked-form";

export { useErrorText } from "./use-checked-form";

/**
 * One form talking to one server action (TECH-08, §19.4). The browser checks with the same Zod schema
 * as the server; server errors land on their fields; whatever was typed always stays.
 * The page may redirect on success, so `onSuccess` is optional.
 */
export function useActionForm<Schema extends z.ZodType<FieldValues, FieldValues>, Data>({
  schema,
  ...options
}: {
  schema: Schema;
  defaultValues: DefaultValues<z.input<Schema>>;
  action: (values: z.input<Schema>) => Promise<Result<Data>>;
  onSuccess?: (data: Data, values: z.input<Schema>) => void;
}) {
  // The raw typed values are sent; the server parses them again with the same schema.
  return useCheckedForm<z.input<Schema>, Data>({ ...options, resolver: zodResolver(schema, undefined, { raw: true }) as never });
}
