"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { localPhone } from "@/core/validation";
import { saveCustomerAction } from "../../actions";
import type { CustomerRecord } from "../../queries";
import { customerRecord } from "../../schema";

/** Adds a customer, or changes one (ADM-02.a). Without a login the email may still be changed. */
export function CustomerForm({ customer }: { customer?: CustomerRecord }) {
  const router = useRouter();
  const id = React.useId();
  const [saved, setSaved] = React.useState(false);
  const save = useVersionedSave(customer?.version ?? 0);
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: customerRecord,
    defaultValues: {
      id: customer?.id ?? "",
      name: customer?.name ?? "",
      phone: localPhone(customer?.phone ?? ""),
      email: customer?.email ?? "",
      locale: customer?.locale ?? "en",
      ownerNotes: customer?.ownerNotes ?? "",
      version: customer?.version ?? 0,
    },
    action: (values) => {
      setSaved(false);
      return save((version) => saveCustomerAction({ ...values, version }));
    },
    onSuccess: (newId) => {
      if (customer) setSaved(true);
      else router.push(`/admin/customers/${newId}`);
    },
  });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      {saved ? <FormMessage tone="success">Saved.</FormMessage> : null}
      <FormMessage>{formError}</FormMessage>
      <Field label="Name" error={errorFor("name")}>
        <Input {...form.register("name")} />
      </Field>
      <Controller
        control={form.control}
        name="phone"
        render={({ field: { onChange, ...field } }) => (
          <Field label="Mobile number" error={errorFor("phone")}>
            <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
          </Field>
        )}
      />
      <Field
        label="Email"
        optional={!customer?.registered}
        help={
          customer?.registered
            ? "They sign in with this address, so it cannot be changed here."
            : "If they register later with this address, they get this record with its history."
        }
        error={errorFor("email")}
      >
        <Input
          type="email"
          readOnly={customer?.registered}
          className={customer?.registered ? "bg-ivory-deep" : undefined}
          {...form.register("email")}
        />
      </Field>
      <Controller
        control={form.control}
        name="locale"
        render={({ field }) => (
          <fieldset>
            <legend id={`${id}-lang`} className="mb-1.5 text-body font-medium">
              Language for emails and documents
            </legend>
            <RadioGroup value={field.value} onValueChange={field.onChange} aria-labelledby={`${id}-lang`} className="flex gap-6">
              {(["en", "bn"] as const).map((locale) => (
                <div key={locale} className="flex min-h-11 items-center gap-3">
                  <RadioGroupItem id={`${id}-${locale}`} value={locale} />
                  <label htmlFor={`${id}-${locale}`}>{locale === "en" ? "English" : "Bengali"}</label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
        )}
      />
      <Field label="Your notes" optional help="Only you see this." error={errorFor("ownerNotes")}>
        <Textarea rows={4} {...form.register("ownerNotes")} />
      </Field>
      <Button type="submit" loading={busy} className="self-start">
        {customer ? "Save changes" : "Add customer"}
      </Button>
    </form>
  );
}
