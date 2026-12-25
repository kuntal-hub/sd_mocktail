"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Controller } from "react-hook-form";
import { CheckField, ChoiceSelect, DateField } from "@/components/admin/fields";
import { FormEnd } from "@/components/admin/owner-form";
import { useActionForm } from "@/components/forms/use-action-form";
import { useRequestKey } from "@/components/forms/use-request-key";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import type { CaseChoices } from "@/modules/bookings/queries";
import { recordEnquiryAction } from "../../actions";
import { ownerEnquiryForm } from "../../schema";

/** A request that came by phone or in person (D-210). Saving it opens the booking. */
export function RecordForm({ choices, customer }: { choices: CaseChoices; customer: { id: string; name: string } | null }) {
  const router = useRouter();
  const once = useRequestKey();
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: ownerEnquiryForm,
    defaultValues: {
      customerId: customer?.id ?? "",
      name: "",
      phone: "",
      email: "",
      locale: "en",
      eventTypeId: "",
      date: "",
      place: "",
      guests: "",
      categoryIds: [],
      message: "",
      key: "0".repeat(32), // replaced when it is sent
    },
    action: (values) => once((key) => recordEnquiryAction({ ...values, key })),
    onSuccess: (bookingId) => router.push(`/admin/bookings/${bookingId}`),
  });
  const chosen = form.watch("categoryIds");
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      {customer ? (
        <p>
          For <strong className="font-medium">{customer.name}</strong>
        </p>
      ) : (
        <>
          <Field label="Customer’s name" error={errorFor("name")}>
            <Input autoComplete="off" {...form.register("name")} />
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
          <Field label="Email" optional help="Quotations and news about the booking go here." error={errorFor("email")}>
            <Input type="email" autoComplete="off" {...form.register("email")} />
          </Field>
          <Controller
            control={form.control}
            name="locale"
            render={({ field }) => (
              <Field label="Language of the quotation">
                <ChoiceSelect
                  value={field.value}
                  onValueChange={field.onChange}
                  choices={[
                    { value: "en", label: "English" },
                    { value: "bn", label: "Bengali" },
                  ]}
                />
              </Field>
            )}
          />
        </>
      )}
      <Controller
        control={form.control}
        name="eventTypeId"
        render={({ field }) => (
          <Field label="Event" error={errorFor("eventTypeId")}>
            <ChoiceSelect value={field.value} onValueChange={field.onChange} choices={choices.eventTypes.map((e) => ({ value: e.id, label: e.name.en }))} />
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="date"
        render={({ field }) => <DateField label="Event date" error={errorFor("date")} value={field.value} onValueChange={field.onChange} />}
      />
      <Field label="Place" error={errorFor("place")}>
        <Input {...form.register("place")} />
      </Field>
      <Field label="Guests" error={errorFor("guests")}>
        <Input inputMode="numeric" className="max-w-40" {...form.register("guests")} />
      </Field>
      <fieldset aria-describedby={errorFor("categoryIds") ? "services-error" : undefined}>
        <legend className="mb-2 font-medium">Services they want</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {choices.categories.map((c) => (
            <CheckField
              key={c.id}
              label={c.name.en}
              value={chosen.includes(c.id)}
              onValueChange={(on) =>
                form.setValue("categoryIds", on ? [...chosen, c.id] : chosen.filter((id) => id !== c.id), { shouldValidate: form.formState.isSubmitted })
              }
            />
          ))}
        </div>
        {errorFor("categoryIds") ? (
          <p id="services-error" role="alert" className="mt-2 text-small font-medium text-danger">
            {errorFor("categoryIds")}
          </p>
        ) : null}
      </fieldset>
      <Field label="What they said" optional error={errorFor("message")}>
        <Textarea rows={3} {...form.register("message")} />
      </Field>
      <FormEnd label="Save the request" busy={busy} formError={formError} />
    </form>
  );
}
