"use client";

import { ChevronDownIcon } from "lucide-react";
import * as React from "react";
import { ChoiceSelect } from "@/components/admin/fields";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { quickAddDishAction } from "../../actions";
import { quickDishInput } from "../../schema";
import { DIET_CHOICES } from "./diet-mark";

/** One dish after the other without leaving the list (FOOD-03). Category and food type stay for the next one. */
export function QuickAdd({ categories, categoryId }: { categories: { id: string; nameEn: string }[]; categoryId: string }) {
  const [added, setAdded] = React.useState<string[]>([]);
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: quickDishInput,
    defaultValues: { nameEn: "", nameBn: "", categoryId, diet: "veg" as "veg" | "nonveg" },
    action: quickAddDishAction,
    onSuccess: (_id, values) => {
      setAdded((list) => [...list, values.nameEn.trim()]);
      form.reset({ ...values, nameEn: "", nameBn: "" });
      form.setFocus("nameEn");
    },
  });
  return (
    <details className="group mb-6 rounded-panel border border-line bg-white" open={categoryId !== "" || undefined}>
      <summary className="flex min-h-13 cursor-pointer items-center justify-between px-4 font-medium text-forest">
        Quick add
        <ChevronDownIcon aria-hidden="true" className="size-5 group-open:rotate-180" />
      </summary>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 border-t border-line p-4">
        <p className="text-charcoal-muted">For several dishes in a row. Everything else can be filled in later.</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.2fr_1.2fr_1fr_1fr_auto] xl:items-start">
          <Field label="Name in English" error={errorFor("nameEn")}>
            <Input autoComplete="off" {...form.register("nameEn")} />
          </Field>
          <Field label="Name in Bengali" optional error={errorFor("nameBn")}>
            <Input lang="bn" autoComplete="off" {...form.register("nameBn")} />
          </Field>
          <Field label="Category" error={errorFor("categoryId")}>
            <ChoiceSelect
              value={form.watch("categoryId")}
              onValueChange={(v) => form.setValue("categoryId", v, { shouldValidate: form.formState.isSubmitted })}
              choices={categories.map((c) => ({ value: c.id, label: c.nameEn }))}
            />
          </Field>
          <Field label="Food type" error={errorFor("diet")}>
            <ChoiceSelect value={form.watch("diet")} onValueChange={(v) => form.setValue("diet", v)} choices={DIET_CHOICES} />
          </Field>
          <Button type="submit" loading={busy} className="self-start xl:mt-7.5">
            Add
          </Button>
        </div>
        <FormMessage>{formError}</FormMessage>
        {added.length > 0 ? <FormMessage tone="success">Added: {added.join(", ")}.</FormMessage> : null}
      </form>
    </details>
  );
}
