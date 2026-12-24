"use client";

import { Controller } from "react-hook-form";
import { FormMessage } from "@/components/forms/form-message";
import { useActionForm } from "@/components/forms/use-action-form";
import { useVersionedSave } from "@/components/forms/use-versioned-save";
import { PanelSection } from "@/components/panel/section";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Textarea } from "@/components/ui/textarea";
import { saveBusinessProfileAction } from "../../actions";
import type { BusinessProfile } from "../../queries";
import { businessProfile, SOCIAL_KEYS, type SocialSite } from "../../schema";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SITES: Record<SocialSite, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
  x: "X (Twitter)",
  linkedin: "LinkedIn",
};

/** Business Profile (ADM-02.s). One form with one save, so nothing typed is lost between sections. */
export function BusinessProfileForm({ profile }: { profile: BusinessProfile }) {
  const save = useVersionedSave(profile.version);
  const { form, submit, formError, errorFor, saved, busy } = useActionForm({
    schema: businessProfile,
    defaultValues: profile,
    action: (values) => save((version) => saveBusinessProfileAction({ ...values, version })),
  });
  const phone = (name: "phone" | "whatsapp", label: string) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field: { onChange, ...field } }) => (
        <Field label={label} optional error={errorFor(name)}>
          <PhoneInput {...field} onValueChange={(raw) => onChange(raw)} />
        </Field>
      )}
    />
  );
  return (
    <form onSubmit={submit} noValidate>
      <PanelSection title="Name" description="Shown on the sign-in pages, in the panels and in emails.">
        <div className="flex flex-col gap-5">
          <Field label="Name in English" error={errorFor("nameEn")}>
            <Input {...form.register("nameEn")} />
          </Field>
          <Field label="Name in Bengali" optional help="If this is empty, the English name is shown." error={errorFor("nameBn")}>
            <Input lang="bn" {...form.register("nameBn")} />
          </Field>
        </div>
      </PanelSection>
      <PanelSection title="Contact" description="How customers reach you.">
        <div className="flex flex-col gap-5">
          {phone("phone", "Phone number")}
          {phone("whatsapp", "WhatsApp number")}
          <Field label="Email" optional error={errorFor("email")}>
            <Input type="email" {...form.register("email")} />
          </Field>
          <Field label="Address in English" optional error={errorFor("addressEn")}>
            <Textarea rows={3} {...form.register("addressEn")} />
          </Field>
          <Field label="Address in Bengali" optional error={errorFor("addressBn")}>
            <Textarea rows={3} lang="bn" {...form.register("addressBn")} />
          </Field>
          <Field
            label="Google Maps link"
            optional
            help="In Google Maps, open your place, choose Share and copy the link."
            error={errorFor("mapUrl")}
          >
            <Input type="url" {...form.register("mapUrl")} />
          </Field>
        </div>
      </PanelSection>
      <PanelSection title="Opening hours" description="A day you leave empty is not shown to customers.">
        <ul className="flex flex-col gap-4">
          {profile.hours.map(({ day }, i) => {
            const closed = form.watch(`hours.${i}.closed`);
            const error = errorFor(`hours.${i}.open`) ?? errorFor(`hours.${i}.close`);
            return (
              <li key={day}>
                <fieldset aria-describedby={error ? `hours-${day}-error` : undefined}>
                  <legend className="float-left w-28 pt-2.5 font-medium">{DAYS[day]}</legend>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <Input
                      type="time"
                      aria-label={`${DAYS[day]}: opens at`}
                      aria-invalid={errorFor(`hours.${i}.open`) ? true : undefined}
                      disabled={closed}
                      className="w-34"
                      {...form.register(`hours.${i}.open`)}
                    />
                    <span className="text-charcoal-muted">to</span>
                    <Input
                      type="time"
                      aria-label={`${DAYS[day]}: closes at`}
                      aria-invalid={errorFor(`hours.${i}.close`) ? true : undefined}
                      disabled={closed}
                      className="w-34"
                      {...form.register(`hours.${i}.close`)}
                    />
                    <Controller
                      control={form.control}
                      name={`hours.${i}.closed`}
                      render={({ field }) => (
                        <span className="flex min-h-11 items-center gap-3">
                          <Checkbox
                            id={`hours-${day}-closed`}
                            aria-label={`${DAYS[day]}: closed`}
                            checked={field.value}
                            onCheckedChange={(on) => field.onChange(on === true)}
                          />
                          <label htmlFor={`hours-${day}-closed`}>Closed</label>
                        </span>
                      )}
                    />
                  </div>
                </fieldset>
                {error ? (
                  <p id={`hours-${day}-error`} role="alert" className="mt-1 text-small font-medium text-danger">
                    {error}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </PanelSection>
      <PanelSection title="Social links" description="Paste the full link of your page.">
        <div className="flex flex-col gap-5">
          {SOCIAL_KEYS.map((site) => (
            <Field key={site} label={SITES[site]} optional error={errorFor(`social.${site}`)}>
              <Input type="url" {...form.register(`social.${site}`)} />
            </Field>
          ))}
        </div>
      </PanelSection>
      <PanelSection title={<span id="payments">Payments</span>} description="Customers will pay to this UPI ID. Check it twice.">
        <div className="flex flex-col gap-5">
          <Field label="UPI ID" optional help="For example yourname@okbank." error={errorFor("upiId")}>
            <Input autoCapitalize="none" spellCheck={false} {...form.register("upiId")} />
          </Field>
          <Field label="Name on the UPI account" optional help="Customers compare it with the name in their payment app." error={errorFor("upiName")}>
            <Input {...form.register("upiName")} />
          </Field>
        </div>
      </PanelSection>
      <div className="flex max-w-xl flex-col items-start gap-4 border-t border-line pt-6">
        {saved ? <FormMessage tone="success">Saved.</FormMessage> : null}
        <FormMessage>{formError}</FormMessage>
        <Button type="submit" loading={busy}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
