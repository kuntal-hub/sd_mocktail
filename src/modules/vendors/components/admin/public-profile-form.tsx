"use client";

import { Controller } from "react-hook-form";
import { BothLanguages, CheckField } from "@/components/admin/fields";
import { FormEnd, useOwnerForm } from "@/components/admin/owner-form";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import type { ServiceKey } from "@/core/service-types";
import { savePublicProfileAction } from "../../actions";
import { publicProfile, type PublicProfileValues } from "../../schema";

/** What visitors read about a vendor on the comparison page. All of it is the owner's own. */
export function PublicProfileForm({ profile, services }: { profile: PublicProfileValues; services: Record<ServiceKey, string> }) {
  const { form, submit, bind, errorFor, formError, saved, busy, invalid } = useOwnerForm({ schema: publicProfile, values: profile, action: savePublicProfileAction });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-5">
      <CheckField label="Show on the website" help="Visitors can then compare them with others and tell you that they would like them." {...bind("published")} />
      <Field label="Name on the website" error={errorFor("name")}>
        <Input {...form.register("name")} />
      </Field>
      <BothLanguages
        label="A few words about them"
        optional
        rows={3}
        help="Do not write a phone number here: customers reach them through you."
        en={form.register("summaryEn")}
        bn={form.register("summaryBn")}
        enError={errorFor("summaryEn")}
        bnError={errorFor("summaryBn")}
      />
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 font-medium">Prices from</legend>
        <p className="text-small text-charcoal-muted">What a customer pays you, at least. If it stays empty, they read “Price on Request”. What the vendor charges you is never shown.</p>
        {profile.prices.map((p, i) => (
          <Controller
            key={p.serviceKey}
            control={form.control}
            name={`prices.${i}.paise`}
            render={({ field: { onChange, ...field } }) => (
              <Field label={services[p.serviceKey]} optional error={errorFor(`prices.${i}.paise`)}>
                <MoneyInput {...field} onValueChange={onChange} />
              </Field>
            )}
          />
        ))}
      </fieldset>
      <FormEnd label="Save" busy={busy} saved={saved} invalid={invalid} formError={formError} />
    </form>
  );
}