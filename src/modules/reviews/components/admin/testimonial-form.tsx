"use client";

import { useRouter } from "next/navigation";
import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveTestimonialAction } from "../../actions";
import { testimonialForm, type TestimonialFormValues } from "../../schema";

const SELECT = "h-11 w-full rounded-crisp border border-line-strong bg-white px-3 text-body";

/** Words a person gave the owner directly (REV-03). Written down as they said them, with their permission. */
export function TestimonialForm({ values, eventTypes, today }: { values: TestimonialFormValues; eventTypes: { id: string; name: string }[]; today: string }) {
  const router = useRouter();
  const { form, submit, formError, errorFor, busy } = useActionForm({
    schema: testimonialForm,
    // The box is ticked by a person every time a testimonial is saved.
    defaultValues: values as never,
    action: saveTestimonialAction,
    onSuccess: () => router.push("/admin/reviews"),
  });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <Field label="Their words" help="Write exactly what they told you. Do not translate or improve it." error={errorFor("text")}>
        <Textarea rows={6} {...form.register("text")} />
      </Field>
      <Field label="Language of these words" error={errorFor("locale")}>
        <select className={SELECT} {...form.register("locale")}>
          <option value="bn">Bengali</option>
          <option value="en">English</option>
        </select>
      </Field>
      <Field label="Name to show" error={errorFor("name")}>
        <Input {...form.register("name")} />
      </Field>
      <Controller
        control={form.control}
        name="date"
        render={({ field }) => (
          <Field label="When they said it" error={errorFor("date")}>
            <DatePicker value={field.value || null} max={today} onValueChange={(v) => field.onChange(v ?? "")} />
          </Field>
        )}
      />
      <Field label="Event" optional error={errorFor("eventTypeId")}>
        <select className={SELECT} {...form.register("eventTypeId")}>
          <option value="">Not stated</option>
          {eventTypes.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="How they gave permission" help="For your records only, for example: WhatsApp message, 12 May." error={errorFor("permissionNote")}>
        <Input {...form.register("permissionNote")} />
      </Field>
      <Controller
        control={form.control}
        name="permission"
        render={({ field }) => (
          <div>
            <span className="flex min-h-11 items-center gap-3">
              <Checkbox
                id="permission"
                checked={field.value as boolean}
                onCheckedChange={(on) => field.onChange(on === true)}
                aria-invalid={errorFor("permission") ? true : undefined}
                aria-describedby={errorFor("permission") ? "permission-error" : undefined}
              />
              <label htmlFor="permission">This person agreed to be named on the website</label>
            </span>
            {errorFor("permission") ? (
              <p id="permission-error" role="alert" className="text-small font-medium text-danger">
                {errorFor("permission")}
              </p>
            ) : null}
          </div>
        )}
      />
      <FormMessage>{formError}</FormMessage>
      <Button type="submit" loading={busy} className="self-start">
        Save testimonial
      </Button>
    </form>
  );
}
